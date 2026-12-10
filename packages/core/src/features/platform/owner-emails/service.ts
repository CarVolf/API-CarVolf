import "server-only";
import { randomUUID } from "node:crypto";
import { and, eq, inArray, isNotNull, isNull, sql, type SQL } from "drizzle-orm";
import { db } from "../../../server/db";
import { garage, garageSetting, garageSubscription, role, staff, verification } from "@bms-carvolf/database/schema";
import { hashInviteToken, INVITE_TTL_MS, inviteIdentifier, newInviteToken, setPasswordUrl } from "../../staff/invite-token";
import { garageAppUrl } from "../../../env";
import type { Audience } from "./schemas";

export const MARKETING_KEY = "owner_marketing";

export type OwnerRecipient = { garageId: string; garageName: string; garageCode: string; name: string; email: string; userId: string | null };
/** An address the Super Admin typed: no garage, name or account. */
export type TypedRecipient = { garageId: null; garageName: null; garageCode: null; name: null; email: string; userId: null };
export type Recipient = OwnerRecipient | TypedRecipient;

/** Who an audience reaches: Garage Admins of its garages, or the typed addresses. */
export async function recipientsFor(audience: Audience, opts: { offer: boolean }): Promise<Recipient[]> {
  // Typed addresses go as typed (already lower-cased and de-duplicated by the schema).
  if (audience.type === "emails") return audience.emails.map((email) => ({ garageId: null, garageName: null, garageCode: null, name: null, email, userId: null }));
  return ownerRecipients(audience, opts);
}

/**
 * Garage Admins (active, with an email) of the garages in the audience. Offers skip garages that
 * unsubscribed. Platform query across garages: each row carries its own garage.
 */
export async function ownerRecipients(audience: Omit<Audience, "emails">, opts: { offer: boolean }): Promise<OwnerRecipient[]> {
  // Without a garage filter this would reach every garage; typed addresses go through recipientsFor.
  if (audience.type === "emails") throw new Error("typed addresses are not Garage Admins");
  const where: (SQL | undefined)[] = [
    isNull(garage.deletedAt),
    isNull(staff.deletedAt),
    eq(staff.status, "active"),
    isNotNull(staff.email),
    eq(role.key, "garage_admin"),
  ];
  if (audience.type === "status") where.push(inArray(garage.status, audience.statuses));
  if (audience.type === "garages") where.push(inArray(garage.id, audience.garageIds));
  if (audience.type === "plan") {
    where.push(
      sql`exists (select 1 from ${garageSubscription} s where s.garage_id = "garage"."id" and s.status in ('trialing','active','past_due') and s.plan_id in (${sql.join(
        audience.planIds.map((id) => sql`${id}::uuid`),
        sql`, `,
      )}))`,
    );
  }
  if (opts.offer) {
    where.push(sql`not exists (select 1 from ${garageSetting} gs where gs.garage_id = "garage"."id" and gs.key = ${MARKETING_KEY} and (gs.value->>'optOut')::boolean)`);
  }
  // tenant-scope: console sends to Garage Admins across garages; each row keeps its garage
  const rows = await db
    .select({ garageId: garage.id, garageName: garage.name, garageCode: garage.code, name: staff.name, email: staff.email, userId: staff.userId })
    .from(staff)
    .innerJoin(garage, eq(garage.id, staff.garageId))
    .innerJoin(role, eq(role.id, staff.roleId))
    .where(and(...where))
    .orderBy(garage.name, staff.name);
  // One email per address, even if someone is Garage Admin in two garages of the audience.
  const seen = new Set<string>();
  return rows.filter((r): r is OwnerRecipient => Boolean(r.email) && !seen.has(r.email!.toLowerCase()) && Boolean(seen.add(r.email!.toLowerCase())));
}

/** A fresh one-time set-password link for a Garage Admin (earlier links stop working). */
export async function ownerResetLink(userId: string): Promise<string> {
  const token = newInviteToken();
  await db.transaction(async (tx) => {
    await tx.delete(verification).where(eq(verification.identifier, inviteIdentifier(userId)));
    await tx.insert(verification).values({ id: randomUUID(), identifier: inviteIdentifier(userId), value: hashInviteToken(token), expiresAt: new Date(Date.now() + INVITE_TTL_MS) });
  });
  return setPasswordUrl(garageAppUrl(), token, userId);
}
