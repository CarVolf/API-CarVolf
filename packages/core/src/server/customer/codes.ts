import "server-only";
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { eq, lt } from "drizzle-orm";
import { customerVerification } from "@bms-carvolf/database/schema";
import { customerAuthSecret } from "../../env";
import { db } from "../db";

/*
 * One-time codes for the customer sign-in (docs/architecture/customer-api-v1.md §2). Better Auth's
 * phone-number plugin keeps its codes in clear text, so CarVolf issues and checks its own: the table
 * holds only keyed hashes of the number and the code.
 *
 * One row per number, under an id worked out from it, so there is only ever one live code. Checking
 * locks that row: of two requests arriving together the second waits, then finds the code used or the
 * wrong try counted. Limits across codes (a new code starts a new count) are the caller's (sign-in.ts).
 */

export const CODE_MINUTES = 5;
/** Wrong tries one code allows; after them the right code is refused too. */
export const MAX_WRONG_CODES = 5;

/** A key for one purpose, derived from CUSTOMER_AUTH_SECRET, so no two uses share one. */
export function customerKey(purpose: "auth" | "phone" | "code"): string {
  return createHmac("sha256", customerAuthSecret()).update(`carvolf/customer/${purpose}/v1`).digest("base64url");
}
const keyed = (purpose: "phone" | "code", value: string) => createHmac("sha256", customerKey(purpose)).update(value).digest("base64url");

/** Stands for a mobile number wherever the number itself must not be written: code rows and rate-limit keys. */
export const phoneHash = (phone: string) => keyed("phone", phone);
const rowId = (phone: string) => `code:${phoneHash(phone)}`;
const codeHash = (phone: string, code: string) => keyed("code", `${phone}:${code}`);

function sameHash(a: string, b: string): boolean {
  const [x, y] = [Buffer.from(a), Buffer.from(b)];
  return x.length === y.length && timingSafeEqual(x, y);
}

/** A new code for this number. It replaces any earlier one. The caller sends it and never logs it. */
export async function issueCode(phone: string): Promise<string> {
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const row = { identifier: phoneHash(phone), value: `${codeHash(phone, code)}.0`, expiresAt: new Date(Date.now() + CODE_MINUTES * 60_000) };
  await db.delete(customerVerification).where(lt(customerVerification.expiresAt, new Date()));
  await db.insert(customerVerification).values({ id: rowId(phone), ...row }).onConflictDoUpdate({ target: customerVerification.id, set: { ...row, updatedAt: new Date() } });
  return code;
}

export async function dropCode(phone: string): Promise<void> {
  await db.delete(customerVerification).where(eq(customerVerification.id, rowId(phone)));
}

/** Whether the code is right. A right one is used up; a wrong one is counted, so this never throws for one (a throw would undo the count). */
export async function checkCode(phone: string, code: string): Promise<boolean> {
  const id = rowId(phone);
  return db.transaction(async (tx) => {
    const [row] = await tx.select().from(customerVerification).where(eq(customerVerification.id, id)).for("update");
    if (!row || row.expiresAt.getTime() <= Date.now()) return false;
    const [hash, count] = row.value.split(".") as [string, string];
    const wrong = Number(count);
    if (!(wrong < MAX_WRONG_CODES)) return false;
    if (sameHash(hash, codeHash(phone, code))) {
      await tx.delete(customerVerification).where(eq(customerVerification.id, id));
      return true;
    }
    await tx.update(customerVerification).set({ value: `${hash}.${wrong + 1}` }).where(eq(customerVerification.id, id));
    return false;
  });
}
