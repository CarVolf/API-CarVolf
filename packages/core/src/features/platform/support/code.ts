import "server-only";
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { supportAccessCode } from "@bms-carvolf/database/schema";
import { uuidv7 } from "@bms-carvolf/database/id";
import type { Tx } from "../../../server/db/types";
import { linkSigningSecret } from "../../../env";
import { SUPPORT_CODE_MAX_ATTEMPTS, SUPPORT_CODE_MINUTES } from "./grant";

/*
 * Support codes (docs/security/rbac-permission-matrix.md → G2). A Garage Admin issues a 6-digit
 * code and reads it to CarVolf support; Open Garage needs it. Only an HMAC-SHA256 of the code is
 * stored, keyed with LINK_SIGNING_SECRET and bound to the row id, so a database read never yields the
 * code. The garage app issues the code and the console checks it, so the key must be one both apps
 * share: their BETTER_AUTH_SECRETs differ by design, and keying with it made every code "wrong". One live code per garage, single use, SUPPORT_CODE_MINUTES long, locked after
 * SUPPORT_CODE_MAX_ATTEMPTS wrong tries.
 */

function key(): string {
  const k = linkSigningSecret();
  if (!k || k.length < 32) throw new Error("LINK_SIGNING_SECRET (or BETTER_AUTH_SECRET) is not set; support codes can't be hashed.");
  return k;
}

function hashCode(id: string, code: string): string {
  return createHmac("sha256", key()).update(`support-access-code:${id}:${code}`, "utf8").digest("hex");
}

function codeMatches(id: string, code: string, stored: string): boolean {
  if (!/^\d{6}$/.test(code)) return false;
  const a = Buffer.from(hashCode(id, code), "hex");
  const b = Buffer.from(stored, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Issue a new code for the garage, revoking any earlier one still live. The plaintext is returned once. */
export async function issueSupportCode(tx: Tx, garageId: string, userId: string): Promise<{ id: string; code: string; expiresAt: Date; revoked: number }> {
  const revoked = await tx
    .update(supportAccessCode)
    .set({ revokedAt: new Date() })
    .where(and(eq(supportAccessCode.garageId, garageId), isNull(supportAccessCode.usedAt), isNull(supportAccessCode.revokedAt)))
    .returning({ id: supportAccessCode.id });
  const id = uuidv7();
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const expiresAt = new Date(Date.now() + SUPPORT_CODE_MINUTES * 60_000);
  await tx.insert(supportAccessCode).values({ id, garageId, codeHash: hashCode(id, code), createdByUserId: userId, expiresAt });
  return { id, code, expiresAt, revoked: revoked.length };
}

export type RedeemResult = { ok: true; codeId: string } | { ok: false; message: string; reason: "none" | "expired" | "locked" | "wrong" };

/**
 * Check a code typed by a Super Admin against the garage's live code, inside the Open Garage
 * transaction. The row is locked so two tries can't both use it. A wrong code counts an attempt
 * and returns (never throws), so the count is kept when the transaction commits. On success the
 * code is marked used; the caller links it to the grant with markSupportCodeGrant.
 */
export async function redeemSupportCode(tx: Tx, garageId: string, code: string, adminUserId: string): Promise<RedeemResult> {
  // tenant-scope: the garage's own latest support code, for the garage being opened (platform-level, G2)
  const [row] = await tx
    .select({
      id: supportAccessCode.id,
      codeHash: supportAccessCode.codeHash,
      attempts: supportAccessCode.attempts,
      // Database clock, as for support grants.
      live: sql<boolean>`${supportAccessCode.expiresAt} > now()`,
    })
    .from(supportAccessCode)
    .where(and(eq(supportAccessCode.garageId, garageId), isNull(supportAccessCode.usedAt), isNull(supportAccessCode.revokedAt)))
    .orderBy(desc(supportAccessCode.createdAt))
    .limit(1)
    .for("update");
  if (!row) return { ok: false, reason: "none", message: "This garage has no support code. Ask the Garage Admin to issue one in Settings → Support Access." };
  if (row.attempts >= SUPPORT_CODE_MAX_ATTEMPTS) return { ok: false, reason: "locked", message: "Too many wrong codes. Ask the Garage Admin to issue a new support code." };
  if (!row.live) return { ok: false, reason: "expired", message: "This support code has expired. Ask the Garage Admin to issue a new one." };
  if (!codeMatches(row.id, code.trim(), row.codeHash)) {
    const attempts = row.attempts + 1;
    await tx.update(supportAccessCode).set({ attempts }).where(and(eq(supportAccessCode.garageId, garageId), eq(supportAccessCode.id, row.id)));
    const left = SUPPORT_CODE_MAX_ATTEMPTS - attempts;
    return {
      ok: false,
      reason: "wrong",
      message: left > 0 ? `That support code is wrong. ${left} ${left === 1 ? "try" : "tries"} left.` : "That support code is wrong, and it's now locked. Ask the Garage Admin to issue a new one.",
    };
  }
  await tx
    .update(supportAccessCode)
    .set({ usedAt: new Date(), usedByUserId: adminUserId })
    .where(and(eq(supportAccessCode.garageId, garageId), eq(supportAccessCode.id, row.id)));
  return { ok: true, codeId: row.id };
}

/** Record which support grant a used code opened. */
export async function markSupportCodeGrant(tx: Tx, garageId: string, codeId: string, grantId: string): Promise<void> {
  await tx.update(supportAccessCode).set({ supportGrantId: grantId }).where(and(eq(supportAccessCode.garageId, garageId), eq(supportAccessCode.id, codeId)));
}
