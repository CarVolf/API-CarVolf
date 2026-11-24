import { describe, expect, it } from "vitest";
import { personPermissions, personRightsOf, sanitizeOverrides, staffPermissions, trimOverrides } from "@/lib/access";
import type { Permissions } from "@/config/role-templates";

/* Per-person View / Edit / Delete on top of a staff member's role. */

const role: Permissions = {
  invoices: ["view", "create", "edit", "export"],
  customers: ["view"],
  staff: ["view", "create", "edit", "delete", "settings"],
};

describe("per-person permissions", () => {
  it("keeps the role when there are no overrides", () => {
    expect(personPermissions(role, {})).toEqual(role);
    expect(personPermissions(role, null)).toEqual(role);
  });

  it("adds rights beyond the role; Edit covers create and edit", () => {
    const p = personPermissions(role, { customers: ["view", "edit", "delete"] });
    expect(p.customers).toEqual(["view", "create", "edit", "delete"]);
  });

  it("takes rights away, keeping the role's Export and Settings while View stays", () => {
    expect(personPermissions(role, { invoices: ["view"] }).invoices).toEqual(["view", "export"]);
    expect(personPermissions(role, { staff: ["view"] }).staff).toEqual(["view", "settings"]);
  });

  it("removes the module when View is off", () => {
    expect(personPermissions(role, { invoices: [] }).invoices).toBeUndefined();
  });

  it("grants a module the role doesn't have", () => {
    expect(personPermissions(role, { payments: ["view"] }).payments).toEqual(["view"]);
  });

  it("drops unknown modules and rights, and any right implies View", () => {
    expect(sanitizeOverrides({ nope: ["view"], invoices: ["delete", "fly"], customers: [] })).toEqual({ invoices: ["view", "delete"], customers: [] });
    expect(sanitizeOverrides("bad")).toEqual({});
  });

  it("reads View / Edit / Delete from a role", () => {
    expect(personRightsOf(role, "invoices")).toEqual(["view", "edit"]);
    expect(personRightsOf(role, "payments")).toEqual([]);
  });

  it("stores only modules that differ from the role", () => {
    expect(trimOverrides(role, { invoices: ["view", "edit"], customers: ["view", "edit"] })).toEqual({ customers: ["view", "edit"] });
  });

  it("never applies overrides to a Garage Admin", () => {
    expect(staffPermissions("garage_admin", role, { staff: [] }).staff).toEqual(role.staff);
    expect(staffPermissions("manager", role, { staff: [] }).staff).toBeUndefined();
  });
});
