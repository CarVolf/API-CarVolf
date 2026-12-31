import "server-only";
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { eq, lt } from "drizzle-orm";
import { customerVerification } from "@bms-carvolf/database/schema";
import { customerAuthSecret } from "../../env";
import { db } from "../db";

/*
 * One-time codes for the customer sign-in, sent by email (docs/architecture/customer-api-v1.md §2). Better
 * Auth's code plugins keep theirs in clear text, so CarVolf issues and checks its own: the table holds
 * only keyed hashes of the address and the code. Callers pass the address as customerEmail writes it
 * (features/customer-app/schemas.ts), so one address has one row however it was typed.
 *
 * One row per address, under an id worked out from it, so there is only ever one live code. Checking
 * locks that row: of two requests arriving together the second waits, then finds the code used or the
 * wrong try counted. Limits across codes (a new code starts a new count) are the caller's (sign-in.ts).
 */

export const CODE_MINUTES = 5;
/** Wrong tries one code allows; after them the right code is refused too. */
export const MAX_WRONG_CODES = 5;

/** A key for one purpose, derived from CUSTOMER_AUTH_SECRET, so no two uses share one. */
export function customerKey(purpose: "auth" | "email" | "code" | "google-token"): string {
  return createHmac("sha256", customerAuthSecret()).update(`carvolf/customer/${purpose}/v1`).digest("base64url");
}
export const keyed = (purpose: "email" | "code" | "google-token", value: string) => createHmac("sha256", customerKey(purpose)).update(value).digest("base64url");

/** Stands for an email address wherever the address itself must not be written: code rows and rate-limit keys. */
export const emailHash = (email: string) => keyed("email", email);
const rowId = (email: string) => `code:${emailHash(email)}`;
const codeHash = (email: string, code: string) => keyed("code", `${email}:${code}`);

function sameHash(a: string, b: string): boolean {
  const [x, y] = [Buffer.from(a), Buffer.from(b)];
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Codes and used Google tokens past their time. */
export async function dropExpired(): Promise<void> {
  await db.delete(customerVerification).where(lt(customerVerification.expiresAt, new Date()));
}

/** A new code for this address. It replaces any earlier one. The caller sends it and never logs it. */
export async function issueCode(email: string): Promise<string> {
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const row = { identifier: emailHash(email), value: `${codeHash(email, code)}.0`, expiresAt: new Date(Date.now() + CODE_MINUTES * 60_000) };
  await dropExpired();
  await db.insert(customerVerification).values({ id: rowId(email), ...row }).onConflictDoUpdate({ target: customerVerification.id, set: { ...row, updatedAt: new Date() } });
  return code;
}

export async function dropCode(email: string): Promise<void> {
  await db.delete(customerVerification).where(eq(customerVerification.id, rowId(email)));
}

/** Whether the code is right. A right one is used up; a wrong one is counted, so this never throws for one (a throw would undo the count). */
export async function checkCode(email: string, code: string): Promise<boolean> {
  const id = rowId(email);
  return db.transaction(async (tx) => {
    const [row] = await tx.select().from(customerVerification).where(eq(customerVerification.id, id)).for("update");
    if (!row || row.expiresAt.getTime() <= Date.now()) return false;
    const [hash, count] = row.value.split(".") as [string, string];
    const wrong = Number(count);
    if (!(wrong < MAX_WRONG_CODES)) return false;
    if (sameHash(hash, codeHash(email, code))) {
      await tx.delete(customerVerification).where(eq(customerVerification.id, id));
      return true;
    }
    await tx.update(customerVerification).set({ value: `${hash}.${wrong + 1}` }).where(eq(customerVerification.id, id));
    return false;
  });
}
