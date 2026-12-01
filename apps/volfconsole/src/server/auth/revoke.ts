import "server-only";
import { and, eq, inArray, isNull, or } from "drizzle-orm";
import { garage, session, staff } from "@bms-carvolf/database/schema";
import type { DbOrTx } from "@/server/db/types";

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

/**
 * Deletes these people's sessions for one app. Also deletes their local-development and untagged
 * sessions, which that app would refuse anyway. Returns how many sessions ended.
 */
export async function revokeAppSessions(tx: DbOrTx, userIds: readonly string[], app: "garage" | "console"): Promise<number> {
  if (userIds.length === 0) return 0;
  const gone = await tx
    .delete(session)
    .where(and(inArray(session.userId, [...userIds]), or(eq(session.app, app), eq(session.app, "local"), isNull(session.app))))
    .returning({ id: session.id });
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
export async function revokeLostGarageAccess(tx: DbOrTx, userIds: readonly (string | null | undefined)[]): Promise<number> {
  const ids = [...new Set(userIds.filter((id): id is string => Boolean(id)))];
  return revokeAppSessions(tx, await withoutGarageAccess(tx, ids), "garage");
}

/** Everyone with a login at this garage (active or not), for a garage-wide change. */
export async function garageLogins(tx: DbOrTx, garageId: string): Promise<string[]> {
  const rows = await tx.selectDistinct({ userId: staff.userId }).from(staff).where(eq(staff.garageId, garageId));
  return rows.map((r) => r.userId).filter((id): id is string => Boolean(id));
}
