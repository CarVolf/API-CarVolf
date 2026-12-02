import "server-only";
import { and, eq, inArray, isNull, like, or } from "drizzle-orm";
import { garage, session, staff, verification } from "@bms-carvolf/database/schema";
import type { DbOrTx } from "@/server/db/types";
import { recordSecurityEvent } from "./security-events";

/**
 * Session revocation when access is taken away (G5, docs/security/rbac-permission-matrix.md).
 * Run inside the same transaction as the change, so access and sessions end together.
 *
 * getContext re-reads roles, memberships and statuses on every request, so a role change already
 * applies on the next request; revocation is for losing an app altogether. It signs people out of
 * one app only: disabling garage staff never ends their console session, and the reverse.
 */

/** Garages whose staff can work: the same statuses the garage guards accept (session.ts). */
const USABLE = ["trial", "active"] as const;

/** Why sessions ended, for the audit trail, and who ended them. */
export type RevokeAudit = { reason: string; actorId?: string | null };

/**
 * Deletes these people's sessions for one app. Also deletes their local-development and untagged
 * sessions, which that app would refuse anyway. Each person who lost a session gets a
 * session_revoked event (G6). Returns how many sessions ended.
 */
export async function revokeAppSessions(tx: DbOrTx, userIds: readonly string[], app: "garage" | "console", audit: RevokeAudit): Promise<number> {
  if (userIds.length === 0) return 0;
  // Losing the console also ends "Trust this device", so the next sign-in asks for a code again.
  if (app === "console") await forgetTrustedDevices(tx, userIds);
  const gone = await tx
    .delete(session)
    .where(and(inArray(session.userId, [...userIds]), or(eq(session.app, app), eq(session.app, "local"), isNull(session.app))))
    .returning({ userId: session.userId });
  const perPerson = new Map<string, number>();
  for (const g of gone) perPerson.set(g.userId, (perPerson.get(g.userId) ?? 0) + 1);
  for (const [userId, count] of perPerson) {
    await recordSecurityEvent(tx, { event: "session_revoked", userId, actorId: audit.actorId, detail: { app, reason: audit.reason, sessions: count } });
  }
  return gone.length;
}

/**
 * Ends every "Trust this device" these people set up (Better Auth's two-factor plugin keeps each
 * as a verification row, identifier trust-device-…, value = user id). Their next console sign-in
 * asks for a code. Returns how many devices were forgotten.
 */
export async function forgetTrustedDevices(tx: DbOrTx, userIds: readonly string[]): Promise<number> {
  if (userIds.length === 0) return 0;
  const gone = await tx
    .delete(verification)
    .where(and(like(verification.identifier, "trust-device-%"), inArray(verification.value, [...userIds])))
    .returning({ id: verification.id });
  return gone.length;
}

/**
 * Of these people, those with no active staff record left in a usable garage: they lose the garage
 * app and are signed out of it. Someone still working at another garage keeps their session; their
 * context simply no longer offers the garage they lost.
 */
export async function withoutGarageAccess(tx: DbOrTx, userIds: readonly string[]): Promise<string[]> {
  if (userIds.length === 0) return [];
  const still = await tx
    .selectDistinct({ userId: staff.userId })
    .from(staff)
    .innerJoin(garage, eq(staff.garageId, garage.id))
    // tenant-scope: a person's own staff records across every garage, to decide whether they keep sign-in
    .where(and(inArray(staff.userId, [...userIds]), eq(staff.status, "active"), isNull(staff.deletedAt), isNull(garage.deletedAt), inArray(garage.status, [...USABLE])));
  const keep = new Set(still.map((r) => r.userId));
  return userIds.filter((id) => !keep.has(id));
}

/** Signs these people out of the garage app if they have no usable garage left. */
export async function revokeLostGarageAccess(tx: DbOrTx, userIds: readonly (string | null | undefined)[], audit: RevokeAudit): Promise<number> {
  const ids = [...new Set(userIds.filter((id): id is string => Boolean(id)))];
  return revokeAppSessions(tx, await withoutGarageAccess(tx, ids), "garage", audit);
}

/** Everyone with a login at this garage (active or not), for a garage-wide change. */
export async function garageLogins(tx: DbOrTx, garageId: string): Promise<string[]> {
  const rows = await tx.selectDistinct({ userId: staff.userId }).from(staff).where(eq(staff.garageId, garageId));
  return rows.map((r) => r.userId).filter((id): id is string => Boolean(id));
}
