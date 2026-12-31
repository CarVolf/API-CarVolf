import "server-only";
import { randomUUID } from "node:crypto";
import { and, eq, ne, notExists, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { customerAccount, customerAuthAccount } from "@bms-carvolf/database/schema";
import type { DbOrTx, Tx } from "../db/types";
import type { GoogleIdentity } from "./google";

/*
 * Which account a proven sign-in belongs to (docs/architecture/customer-api-v1.md §2). The verified email
 * is the customer, whether an emailed code or Google proved it. A mobile number never finds an account.
 */

/** Keeps a name the customer gave; only an empty one takes the new one. */
const nameIfNone = (name: string) => sql`case when ${customerAccount.name} = '' then ${name} else ${customerAccount.name} end`;

/** The account of a proven address, made now if there is none. One statement, so two sign-ins at once make one account. */
export async function accountForEmail(conn: DbOrTx, email: string, name = ""): Promise<string> {
  const [row] = await conn
    .insert(customerAccount)
    .values({ id: randomUUID(), email, emailVerified: true, name })
    .onConflictDoUpdate({ target: customerAccount.email, set: { emailVerified: true, name: nameIfNone(name) } })
    .returning({ id: customerAccount.id });
  return row!.id;
}

/**
 * The account of a proven Google customer: by Google's own id (`sub`) first, because their address can
 * change, then by the address. The row's id is made from the `sub`, so one Google customer has one row.
 */
export async function accountForGoogle(tx: Tx, { sub, email, name }: GoogleIdentity): Promise<string> {
  const id = `google:${sub}`;
  const [known] = await tx.select({ accountId: customerAuthAccount.userId }).from(customerAuthAccount).where(eq(customerAuthAccount.id, id));
  if (known) {
    await tx.update(customerAccount).set({ name: nameIfNone(name) }).where(eq(customerAccount.id, known.accountId));
    // Their address changed at Google: follow it, or whoever gets the old one next could open this account
    // with a code. If the new one already has an account, both stay as they are and nothing is merged.
    const other = alias(customerAccount, "other");
    await tx
      .update(customerAccount)
      .set({ email })
      .where(and(eq(customerAccount.id, known.accountId), ne(customerAccount.email, email), notExists(tx.select({ id: other.id }).from(other).where(eq(other.email, email)))));
    return known.accountId;
  }
  const accountId = await accountForEmail(tx, email, name);
  // An address belongs to one Google customer at a time, so an earlier one no longer has it.
  await tx.delete(customerAuthAccount).where(and(eq(customerAuthAccount.userId, accountId), eq(customerAuthAccount.providerId, "google")));
  await tx.insert(customerAuthAccount).values({ id, userId: accountId, accountId: sub, providerId: "google" }).onConflictDoNothing();
  return accountId;
}
