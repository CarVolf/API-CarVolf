import { describe, expect, it } from "vitest";
import { adminChangeBlocked } from "@bms-carvolf/core/features/platform/admins/rules";
import { inviteAdminSchema, updateAdminSchema } from "@bms-carvolf/core/features/platform/admins/schemas";

const me = { userId: "me", role: "super_admin" as const, status: "active" as const };
const other = { userId: "other", role: "super_admin" as const, status: "active" as const };

describe("admin change rules", () => {
  it("stops self-demotion and self-disabling", () => {
    expect(adminChangeBlocked("me", me, { role: "admin" }, 3)).toMatch(/own role/);
    expect(adminChangeBlocked("me", me, { status: "disabled" }, 3)).toMatch(/your own access/);
    expect(adminChangeBlocked("me", me, { role: "super_admin", status: "active" }, 1)).toBeNull();
  });

  it("keeps the last active Super Admin", () => {
    expect(adminChangeBlocked("me", other, { role: "admin" }, 1)).toMatch(/At least one active Super Admin/);
    expect(adminChangeBlocked("me", other, { status: "disabled" }, 1)).toMatch(/At least one active Super Admin/);
    expect(adminChangeBlocked("me", other, { role: "admin" }, 2)).toBeNull();
  });

  it("doesn't count invited or disabled Super Admins as the last one", () => {
    expect(adminChangeBlocked("me", { ...other, status: "invited" }, { status: "disabled" }, 1)).toBeNull();
    expect(adminChangeBlocked("me", { userId: "a", role: "admin", status: "active" }, { status: "disabled" }, 1)).toBeNull();
  });
});

describe("admin schemas", () => {
  it("lower-cases the email and clears areas for Super Admins", () => {
    const v = inviteAdminSchema.parse({ name: "Priya", email: " Priya@CarVolf.in ", role: "super_admin", areas: ["garages"] });
    expect(v).toEqual({ name: "Priya", email: "priya@carvolf.in", role: "super_admin", platformRoleId: null, areas: [] });
  });

  it("needs at least one known area for an Admin and de-duplicates them", () => {
    expect(updateAdminSchema.safeParse({ role: "admin", areas: [] }).success).toBe(false);
    expect(updateAdminSchema.safeParse({ role: "admin", areas: ["billing"] }).success).toBe(false);
    expect(updateAdminSchema.parse({ role: "admin", areas: ["plans", "garages", "plans"] }).areas).toEqual(["garages", "plans"]);
  });
});
