"use server";

import { cookies } from "next/headers";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "../../../server/db";
import { garage, supportGrant } from "@bms-carvolf/database/schema";
import { assertPlatform, BRANCH_COOKIE, ForbiddenError, getContext, SUPPORT_COOKIE } from "../../../server/auth/session";
import { recordSecurityEvent } from "../../../server/auth/security-events";
import { logPlatformActivity } from "../../../server/platform-audit";
import { fieldErrorsFrom, type ActionResult } from "../../../lib/action";
import { limit, RATE_LIMITS, tooManyMessage } from "../../../server/rate-limit";
import { SUPPORT_GRANT_MINUTES } from "./grant";
import { markSupportCodeGrant, redeemSupportCode } from "./code";

const COOKIE = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/", maxAge: SUPPORT_GRANT_MINUTES * 60 };

const openSchema = z.object({
  reason: z.string().trim().min(5, "Say why you need to open this garage, e.g. the support ticket.").max(500, "Keep it under 500 characters."),
  code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit support code the garage gave you."),
});
export type OpenGarageInput = z.input<typeof openSchema>;

/**
 * Open Garage: a Super Admin works inside one garage with its Garage Admin rights, using the
 * garage's own screens, for SUPPORT_GRANT_MINUTES (G2, docs/security/rbac-permission-matrix.md).
 * Needs a reason and the garage's one-time support code (issued by its Garage Admin in Settings →
 * Support Access; see ./code.ts), so a garage is opened only with its admin's consent. Creates a
 * support_grant row (ending any other open one of theirs) and puts only its id in the cookie;
 * every request re-checks the row. Every change inside is logged with
 * "(CarVolf Support)" as the actor.
 */
export async function openGarageAsSupport(garageId: string, input: OpenGarageInput): Promise<ActionResult<{ href: string }>> {
  let ctx;
  try {
    ctx = await assertPlatform("garages", { superAdmin: true });
  } catch (err) {
    if (err instanceof ForbiddenError) return { ok: false, message: err.message };
    throw err;
  }
  const parsed = openSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error) };
  const { reason, code } = parsed.data;
  if (!/^[0-9a-f-]{36}$/i.test(garageId)) return { ok: false, message: "This garage no longer exists." };
  const [g] = await db.select({ id: garage.id, name: garage.name, code: garage.code }).from(garage).where(and(eq(garage.id, garageId), isNull(garage.deletedAt)));
  if (!g) return { ok: false, message: "This garage no longer exists." };
  const limited = await limit(`support-code:admin:${ctx.user.id}`, RATE_LIMITS.supportCodeAdmin);
  if (!limited.allowed) return { ok: false, message: tooManyMessage(limited.retryAfter, "support code tries") };

  const result = await db.transaction(async (tx) => {
    // The code first: a refusal returns (never throws) so the attempt count and event are kept.
    const redeemed = await redeemSupportCode(tx, g.id, code, ctx.user.id);
    if (!redeemed.ok) {
      await recordSecurityEvent(tx, { event: "support_code_failed", userId: ctx.user.id, detail: { garageId: g.id, reason: redeemed.reason } });
      return { refused: redeemed.message } as const;
    }
    // One garage at a time: a new opening ends any other open grant of theirs.
    // tenant-scope: a Super Admin's own open support grants, whichever garage they are for (platform-level, G2)
    const replaced = await tx
      .update(supportGrant)
      .set({ endedAt: new Date(), endReason: "replaced" })
      .where(and(eq(supportGrant.adminUserId, ctx.user.id), isNull(supportGrant.endedAt)))
      .returning({ id: supportGrant.id, garageId: supportGrant.garageId });
    for (const r of replaced) await recordSecurityEvent(tx, { event: "support_closed", userId: ctx.user.id, detail: { grantId: r.id, garageId: r.garageId, reason: "replaced" } });
    const [row] = await tx
      .insert(supportGrant)
      .values({ garageId: g.id, adminUserId: ctx.user.id, reason, expiresAt: new Date(Date.now() + SUPPORT_GRANT_MINUTES * 60_000) })
      .returning({ id: supportGrant.id, expiresAt: supportGrant.expiresAt });
    await markSupportCodeGrant(tx, g.id, redeemed.codeId, row!.id);
    await logPlatformActivity(tx, ctx, g.id, {
      action: "update",
      entityType: "garage",
      entityId: g.id,
      summary: `Opened ${g.name} (${g.code}) in support mode for ${SUPPORT_GRANT_MINUTES} minutes: ${reason}`,
      after: { supportGrantId: row!.id, supportCodeId: redeemed.codeId, reason, expiresAt: row!.expiresAt.toISOString() },
    });
    await recordSecurityEvent(tx, { event: "support_opened", userId: ctx.user.id, detail: { grantId: row!.id, garageId: g.id, minutes: SUPPORT_GRANT_MINUTES } });
    return { grant: row! } as const;
  });
  if (!result.grant) {
    const message = result.refused ?? "The garage couldn't be opened. Try again.";
    return { ok: false, message, fieldErrors: { code: [message] } };
  }
  const { grant } = result;

  const store = await cookies();
  store.set(SUPPORT_COOKIE, grant.id, COOKIE);
  store.delete(BRANCH_COOKIE);
  return { ok: true, data: { href: "/" }, message: `Working in ${g.name} as CarVolf support for ${SUPPORT_GRANT_MINUTES} minutes.` };
}

/** Leave support mode: ends the grant and goes back to that garage's console page. */
export async function exitGarageSupport(): Promise<ActionResult<{ href: string }>> {
  const ctx = await getContext();
  const store = await cookies();
  store.delete(SUPPORT_COOKIE);
  store.delete(BRANCH_COOKIE);
  if (ctx?.support && ctx.supportGrant && ctx.garage && ctx.platform) {
    const grantId = ctx.supportGrant.id;
    const garageRef = ctx.garage;
    await db.transaction(async (tx) => {
      // tenant-scope: one support grant, by its id, belonging to the signed-in Super Admin (platform-level, G2)
      await tx.update(supportGrant).set({ endedAt: new Date(), endReason: "exited" }).where(and(eq(supportGrant.id, grantId), isNull(supportGrant.endedAt)));
      await logPlatformActivity(tx, ctx as Parameters<typeof logPlatformActivity>[1], garageRef.id, {
        action: "update",
        entityType: "garage",
        entityId: garageRef.id,
        summary: `Left support mode in ${garageRef.name} (${garageRef.code})`,
      });
      await recordSecurityEvent(tx, { event: "support_closed", userId: ctx.user.id, detail: { grantId, garageId: garageRef.id, reason: "exited" } });
    });
    return { ok: true, data: { href: `/admin/garages/${garageRef.id}` } };
  }
  return { ok: true, data: { href: "/admin/garages" } };
}
