import { MODULE_KEYS, RIGHTS, type ModuleKey, type Right } from "@/config/modules";
import { ROLE_TEMPLATES, type Permissions } from "@/config/role-templates";

/**
 * Pure staff and role rules, shared by server actions and unit tests. No database access.
 */

export const ADMIN_ROLE_KEY = "garage_admin";

export type AdminCandidate = {
  id: string;
  roleKey: string | null;
  status: "active" | "invited" | "disabled";
  /** Has a usable login (linked user with a password). */
  hasLogin: boolean;
  archived?: boolean;
};

/** Counts toward "at least one Garage Admin must remain": active, not archived, can sign in, admin role. */
export function isWorkingAdmin(s: AdminCandidate): boolean {
  return s.roleKey === ADMIN_ROLE_KEY && s.status === "active" && s.hasLogin && !s.archived;
}

/**
 * True when applying `change` to staff `id` would leave the garage with no working Garage Admin.
 * Garages that already have none (bad data) are not blocked from fixing other records,
 * only from making it worse for the record that was an admin.
 */
export function breaksLastAdmin(members: readonly AdminCandidate[], id: string, change: Partial<Omit<AdminCandidate, "id">>): boolean {
  const target = members.find((m) => m.id === id);
  if (!target || !isWorkingAdmin(target)) return false;
  const after = members.map((m) => (m.id === id ? { ...m, ...change } : m));
  return !after.some(isWorkingAdmin);
}

/** Any right other than view implies view; unknown modules and rights are dropped. Stable order. */
export function normalizePermissions(raw: Partial<Record<string, readonly string[]>>): Permissions {
  const out: Permissions = {};
  for (const key of MODULE_KEYS) {
    const given = raw[key];
    if (!given?.length) continue;
    const set = new Set(given.filter((r): r is Right => (RIGHTS as readonly string[]).includes(r)));
    if (set.size === 0) continue;
    set.add("view");
    out[key] = RIGHTS.filter((r) => set.has(r));
  }
  return out;
}

/** Rights present in `current` but missing from `next`. */
export function removedRights(current: Permissions, next: Permissions): { module: ModuleKey; right: Right }[] {
  const out: { module: ModuleKey; right: Right }[] = [];
  for (const key of MODULE_KEYS) {
    for (const right of current[key] ?? []) {
      if (!next[key]?.includes(right)) out.push({ module: key, right });
    }
  }
  return out;
}

/** Every right in `inner` is also in `outer`. */
export function isWithin(inner: Permissions, outer: Permissions): boolean {
  return removedRights(inner, outer).length === 0;
}

/**
 * Who may assign or manage a staff member holding `rolePermissions`: anyone with the staff
 * settings right, otherwise only when that role grants nothing the actor doesn't have.
 * Stops a manager from creating a Garage Admin or editing the owner.
 */
export function canManageRole(actor: { permissions: Permissions; hasStaffSettings: boolean }, rolePermissions: Permissions): boolean {
  return actor.hasStaffSettings || isWithin(rolePermissions, actor.permissions);
}

/** Highest numeric suffix among EMP-0001 or CVG001_0001 style codes, 0 when none. */
export function maxEmployeeNumber(codes: readonly string[]): number {
  let max = 0;
  for (const code of codes) {
    const m = /^(?:EMP-|[A-Z0-9-]+_)(\d+)$/.exec(code);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return max;
}

/** "Senior Technician (Night)" → "senior_technician_night"; never one of the reserved keys. */
export function roleKeyFrom(name: string, taken: readonly string[]): string {
  const base =
    name
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 40) || "role";
  const used = new Set([...taken, ...ROLE_TEMPLATES.map((t) => t.key)]);
  let key = base;
  for (let i = 2; used.has(key); i++) key = `${base}_${i}`;
  return key;
}

/** Plan staff limit: null (unlimited) never blocks. */
export function atStaffLimit(activeCount: number, maxStaff: number | null | undefined): boolean {
  return maxStaff != null && activeCount >= maxStaff;
}
