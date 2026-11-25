import { ALWAYS_ON, isModuleKey, LANDING_ORDER, SCREEN_MODULES, CURRENT_RELEASE, moduleDef, type ModuleKey, type Right } from "@/config/modules";
import type { Permissions } from "@/config/role-templates";

/**
 * Pure access rules, shared by the server (guards) and the UI (navigation, buttons).
 * Effective access = role rights ∩ modules the garage has. Always re-checked on the server.
 */

export type ModuleOverride = { moduleKey: string; enabled: boolean };

/** Modules a garage has: plan modules, then per-garage overrides (on or off), plus always-on. */
export function enabledModules(planModules: readonly string[], overrides: readonly ModuleOverride[] = []): ModuleKey[] {
  const set = new Set<ModuleKey>(planModules.filter(isModuleKey));
  for (const o of overrides) {
    if (!isModuleKey(o.moduleKey)) continue;
    if (o.enabled) set.add(o.moduleKey);
    else set.delete(o.moduleKey);
  }
  for (const key of ALWAYS_ON) set.add(key);
  return [...set];
}

/**
 * Service steps a garage turns on for itself in Settings → Workflow. Off by default: a new
 * garage creates Job Cards directly and completes them without QC. A step can only be
 * switched on if the plan (with overrides) includes it.
 */
export const WORKFLOW_MODULES = ["check_in", "inspections", "qc"] as const satisfies readonly ModuleKey[];
export type WorkflowModule = (typeof WORKFLOW_MODULES)[number];
export type WorkflowSwitches = Record<WorkflowModule, boolean>;

/** Modules a garage uses: what it has (enabledModules) minus the workflow steps it left off. */
export function garageModules(planModules: readonly string[], overrides: readonly ModuleOverride[] = [], workflow?: Partial<WorkflowSwitches> | null): ModuleKey[] {
  return enabledModules(planModules, overrides).filter((m) => !(WORKFLOW_MODULES as readonly string[]).includes(m) || workflow?.[m as WorkflowModule] === true);
}

/** Drop unknown modules/rights from stored role JSON so bad data can't grant anything. */
export function sanitizePermissions(raw: unknown): Permissions {
  if (!raw || typeof raw !== "object") return {};
  const out: Permissions = {};
  for (const [key, rights] of Object.entries(raw as Record<string, unknown>)) {
    if (!isModuleKey(key) || !Array.isArray(rights)) continue;
    const valid = rights.filter((r): r is Right =>
      ["view", "create", "edit", "delete", "export", "settings"].includes(r as string),
    );
    if (valid.length) out[key] = [...new Set(valid)];
  }
  return out;
}

export type Access = {
  modules: readonly ModuleKey[];
  permissions: Permissions;
};

export function can(access: Access | null | undefined, module: ModuleKey, right: Right = "view"): boolean {
  if (!access) return false;
  if (!access.modules.includes(module)) return false;
  return access.permissions[module]?.includes(right) ?? false;
}

/** A feature switch (ModuleDef.feature) the garage has on. Features carry no role rights. */
export function hasFeature(access: Access | null | undefined, feature: ModuleKey): boolean {
  return Boolean(access?.modules.includes(feature));
}

/** Modules the user can open and that are built in the current release, in registry order. */
export function visibleModules(access: Access | null | undefined) {
  return SCREEN_MODULES.filter((m) => m.release <= CURRENT_RELEASE && can(access, m.key, "view"));
}

/** First screen this person can open, or null when their role grants nothing usable. */
export function landingPath(access: Access | null | undefined): string | null {
  const key = LANDING_ORDER.find((m) => can(access, m, "view"));
  return key ? moduleDef(key).href : null;
}

/*
 * Per-person permissions (Staff → a person → Permissions). A person inherits their role's
 * rights; a module listed in their overrides uses the View / Edit / Delete chosen for them
 * instead. Edit covers adding and changing records (create + edit). Export and Settings stay
 * as the role has them, and only while the person can still view the module.
 */

export const PERSON_RIGHTS = ["view", "edit", "delete"] as const;
export type PersonRight = (typeof PERSON_RIGHTS)[number];
export type PermissionOverrides = Partial<Record<ModuleKey, PersonRight[]>>;

/** Drop unknown modules/rights from stored overrides; any right implies view. An empty list means no access. */
export function sanitizeOverrides(raw: unknown): PermissionOverrides {
  if (!raw || typeof raw !== "object") return {};
  const out: PermissionOverrides = {};
  for (const [key, rights] of Object.entries(raw as Record<string, unknown>)) {
    if (!isModuleKey(key) || !Array.isArray(rights)) continue;
    const set = new Set(rights.filter((r): r is PersonRight => (PERSON_RIGHTS as readonly string[]).includes(r as string)));
    if (set.size) set.add("view");
    out[key] = PERSON_RIGHTS.filter((r) => set.has(r));
  }
  return out;
}

/** View / Edit / Delete as a role grants them for one module. */
export function personRightsOf(permissions: Permissions, module: ModuleKey): PersonRight[] {
  const rights = permissions[module] ?? [];
  const out: PersonRight[] = [];
  if (rights.includes("view")) out.push("view");
  if (rights.includes("edit") || rights.includes("create")) out.push("edit");
  if (rights.includes("delete")) out.push("delete");
  return out;
}

/** A person's effective rights: their role's, with each overridden module replaced. */
export function personPermissions(role: Permissions, overrides: PermissionOverrides | null | undefined): Permissions {
  if (!overrides) return role;
  const out: Permissions = { ...role };
  for (const [key, chosen] of Object.entries(overrides) as [ModuleKey, PersonRight[]][]) {
    if (!chosen.includes("view")) {
      delete out[key];
      continue;
    }
    const kept = (role[key] ?? []).filter((r) => r === "export" || r === "settings");
    const set = new Set<Right>(["view", ...kept]);
    if (chosen.includes("edit")) {
      set.add("create");
      set.add("edit");
    }
    if (chosen.includes("delete")) set.add("delete");
    out[key] = (["view", "create", "edit", "delete", "export", "settings"] as const).filter((r) => set.has(r));
  }
  return out;
}

/** Keep only overrides that differ from the role, so "Customised" means something. */
export function trimOverrides(role: Permissions, overrides: PermissionOverrides): PermissionOverrides {
  const out: PermissionOverrides = {};
  for (const [key, chosen] of Object.entries(overrides) as [ModuleKey, PersonRight[]][]) {
    if (chosen.join() !== personRightsOf(role, key).join()) out[key] = chosen;
  }
  return out;
}

/** What a staff member can do, from stored role JSON and their overrides. Garage Admin ignores overrides, so the garage can't lock itself out. */
export function staffPermissions(roleKey: string | null | undefined, rolePermissions: unknown, overrides: unknown): Permissions {
  const base = sanitizePermissions(rolePermissions);
  return roleKey === "garage_admin" ? base : personPermissions(base, sanitizeOverrides(overrides));
}
