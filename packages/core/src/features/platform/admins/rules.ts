import type { AdminRole, AdminStatus } from "./schemas";

export type AdminRecord = { userId: string; role: AdminRole; status: AdminStatus };

/**
 * Pure checks for changing a console admin. Returns the reason it's refused, or null.
 * `activeSuperAdmins` is the count of active Super Admins, read with those rows locked.
 */
export function adminChangeBlocked(
  actorUserId: string,
  target: AdminRecord,
  next: { role?: AdminRole; status?: AdminStatus },
  activeSuperAdmins: number,
): string | null {
  const role = next.role ?? target.role;
  const status = next.status ?? target.status;
  const isSelf = target.userId === actorUserId;
  if (isSelf && role !== target.role) return "You can't change your own role. Ask another Super Admin.";
  if (isSelf && status !== "active") return "You can't disable your own access.";
  const wasActiveSuper = target.role === "super_admin" && target.status === "active";
  const staysActiveSuper = role === "super_admin" && status === "active";
  if (wasActiveSuper && !staysActiveSuper && activeSuperAdmins <= 1) return "At least one active Super Admin must remain. Make someone else a Super Admin first.";
  return null;
}
