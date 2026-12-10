import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { eq } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "@bms-carvolf/database/schema";

/*
 * Privilege escalation inside a garage. A person on a custom role that carries the staff
 * settings right (but is not a Garage Admin) must not be able to promote themselves, hand out
 * the Garage Admin role, change or take over a Garage Admin, or widen their own role's rights.
 * Every refusal is checked through the real server actions, and the database is unchanged.
 */

const url = process.env.TEST_DATABASE_URL;

const auth = vi.hoisted(() => ({ ctx: null as unknown }));
vi.mock("@bms-carvolf/core/server/auth/session", () => {
  class ForbiddenError extends Error {}
  return {
    ForbiddenError,
    assertCan: async (module: string, right: string) => {
      const c = auth.ctx as { access: { permissions: Record<string, string[]> } };
      if (!c.access.permissions[module]?.includes(right)) throw new ForbiddenError("You don't have access to this.");
      return c;
    },
  };
});
vi.mock("next/cache", () => ({ revalidatePath: () => undefined, revalidateTag: () => undefined, updateTag: () => undefined, cacheLife: () => undefined, cacheTag: () => undefined }));

const ALL_STAFF = ["view", "create", "edit", "delete", "export", "settings"];
const LEAD_RIGHTS = { staff: ALL_STAFF, invoices: ["view"] };

describe.skipIf(!url)("privilege escalation (integration)", () => {
  const pool = new Pool({ connectionString: url, max: 1 });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  const stamp = Date.now().toString().slice(-8);
  const ownerUser = `esc-owner-${stamp}`;
  const leadUser = `esc-lead-${stamp}`;
  const ids = { garage: "", branch: "", adminRole: "", leadRole: "", techRole: "", acctRole: "", owner: "", lead: "", tech: "", acct: "" };

  const asLead = () => ({
    user: { id: leadUser, name: "Lead", email: `${leadUser}@example.test` },
    garage: { id: ids.garage, name: "Escalation Garage", code: `ESC${stamp}`, status: "active" },
    staff: { id: ids.lead, name: "Lead", roleKey: "people_lead", roleName: "People Lead" },
    branch: { id: ids.branch, name: "Main", code: "MAIN" },
    access: { modules: ["staff", "invoices"], permissions: LEAD_RIGHTS },
    support: false,
    supportGrant: null,
    platform: null,
  });
  const asOwner = () => ({
    ...asLead(),
    user: { id: ownerUser, name: "Owner", email: `${ownerUser}@example.test` },
    staff: { id: ids.owner, name: "Owner", roleKey: "garage_admin", roleName: "Garage Admin" },
    access: { modules: ["staff", "invoices"], permissions: { staff: ALL_STAFF, invoices: ["view", "create", "edit"] } },
  });

  const form = (name: string, roleId: string, phone: string) => ({
    name,
    phone,
    roleId,
    branchIds: [ids.branch],
    homeBranchId: ids.branch,
    employmentType: "full_time" as const,
    isDriver: false,
    status: "active" as const,
  });

  const snapshot = async () => ({
    staff: await db
      .select({ id: schema.staff.id, roleId: schema.staff.roleId, status: schema.staff.status, deletedAt: schema.staff.deletedAt })
      .from(schema.staff)
      .where(eq(schema.staff.garageId, ids.garage)),
    roles: await db.select({ id: schema.role.id, permissions: schema.role.permissions }).from(schema.role).where(eq(schema.role.garageId, ids.garage)),
    invites: await db.select({ id: schema.verification.id }).from(schema.verification).where(eq(schema.verification.identifier, `staff-invite:${ownerUser}`)),
  });

  beforeAll(async () => {
    await db.insert(schema.user).values([
      { id: ownerUser, name: "Owner", email: `${ownerUser}@example.test` },
      { id: leadUser, name: "Lead", email: `${leadUser}@example.test` },
    ]);
    const [g] = await db.insert(schema.garage).values({ code: `ESC${stamp}`, name: "Escalation Garage", status: "active" }).returning();
    ids.garage = g!.id;
    const [b] = await db.insert(schema.branch).values({ garageId: ids.garage, code: "MAIN", name: "Main", isPrimary: true }).returning();
    ids.branch = b!.id;
    const [admin] = await db.insert(schema.role).values({ garageId: ids.garage, key: "garage_admin", name: "Garage Admin", isSystem: true, permissions: { staff: ALL_STAFF, invoices: ["view", "create", "edit", "delete", "export", "settings"] } }).returning();
    const [lead] = await db.insert(schema.role).values({ garageId: ids.garage, key: "people_lead", name: "People Lead", permissions: LEAD_RIGHTS }).returning();
    const [tech] = await db.insert(schema.role).values({ garageId: ids.garage, key: "technician", name: "Technician", isSystem: true, permissions: { invoices: ["view"] } }).returning();
    // Wider than the lead's own rights (invoices create/edit), but not Garage Admin.
    const [acct] = await db.insert(schema.role).values({ garageId: ids.garage, key: "accountant", name: "Accountant", isSystem: true, permissions: { invoices: ["view", "create", "edit"] } }).returning();
    ids.acctRole = acct!.id;
    ids.adminRole = admin!.id;
    ids.leadRole = lead!.id;
    ids.techRole = tech!.id;
    const rows = await db
      .insert(schema.staff)
      .values([
        { garageId: ids.garage, employeeCode: "EMP-0001", name: "Owner", phone: "+919829012345", roleId: ids.adminRole, userId: ownerUser },
        { garageId: ids.garage, employeeCode: "EMP-0002", name: "Lead", phone: "+919829012346", roleId: ids.leadRole, userId: leadUser },
        { garageId: ids.garage, employeeCode: "EMP-0003", name: "Tech", phone: "+919829012347", roleId: ids.techRole },
        { garageId: ids.garage, employeeCode: "EMP-0004", name: "Acct", phone: "+919829012349", email: `esc-acct-${stamp}@example.test`, roleId: ids.acctRole },
      ])
      .returning();
    [ids.owner, ids.lead, ids.tech, ids.acct] = rows.map((r) => r.id) as [string, string, string, string];
    await db.insert(schema.staffBranch).values(rows.map((r) => ({ staffId: r.id, branchId: ids.branch, isHome: true })));
  });

  afterAll(async () => {
    if (ids.garage) {
      await db.delete(schema.activityLog).where(eq(schema.activityLog.garageId, ids.garage));
      await db.delete(schema.garage).where(eq(schema.garage.id, ids.garage));
    }
    await db.delete(schema.verification).where(eq(schema.verification.identifier, `staff-invite:${ownerUser}`));
    await db.delete(schema.user).where(eq(schema.user.id, ownerUser));
    await db.delete(schema.user).where(eq(schema.user.id, leadUser));
    await pool.end();
    await (globalThis as { pool?: Pool }).pool?.end();
  });

  it("refuses every route to Garage Admin for a non-admin with the staff settings right", async () => {
    auth.ctx = asLead();
    const staff = await import("@bms-carvolf/core/features/staff/actions");
    const roles = await import("@bms-carvolf/core/features/staff/role-actions");
    const before = await snapshot();

    // Promote themselves.
    const self = await staff.updateStaff(ids.lead, form("Lead", ids.adminRole, "9829012346"));
    expect(self.ok).toBe(false);
    // Change their own role at all.
    const sideways = await staff.updateStaff(ids.lead, form("Lead", ids.techRole, "9829012346"));
    expect(sideways).toMatchObject({ ok: false, fieldErrors: { roleId: [expect.stringMatching(/your own role/)] } });
    // Give someone else the Garage Admin role, or add a new Garage Admin.
    expect((await staff.updateStaff(ids.tech, form("Tech", ids.adminRole, "9829012347"))).message).toMatch(/Only a Garage Admin/);
    expect((await staff.createStaff(form("New Admin", ids.adminRole, "9829012348"))).message).toMatch(/Only a Garage Admin|rights you don't have/);
    // Change, deactivate, delete or reset the login of the Garage Admin.
    expect((await staff.updateStaff(ids.owner, form("Owner", ids.techRole, "9829012345"))).message).toMatch(/Only a Garage Admin|rights you don't have/);
    expect((await staff.setStaffStatus(ids.owner, "disabled")).message).toMatch(/Only a Garage Admin|rights you don't have/);
    expect((await staff.deleteStaff(ids.owner)).message).toMatch(/Only a Garage Admin|rights you don't have/);
    expect((await staff.giveLoginAccess(ids.owner)).message).toMatch(/Only a Garage Admin|rights you don't have/);
    // Widen their own role, edit the admin role, or create roles beyond their own rights.
    expect((await roles.saveRole(ids.leadRole, { permissions: { ...LEAD_RIGHTS, invoices: ["view", "create", "edit", "delete"] } })).message).toMatch(/your own role/);
    expect((await roles.saveRole(ids.adminRole, { permissions: { staff: ALL_STAFF } })).message).toMatch(/Only a Garage Admin/);
    expect((await roles.saveRole(ids.techRole, { permissions: { invoices: ["view", "create", "edit", "delete"] } })).message).toMatch(/rights you don't have/);
    // Copying the admin role would create a role with rights the lead doesn't have.
    expect((await roles.duplicateRole(ids.adminRole)).message).toMatch(/rights you don't have/);

    expect(await snapshot()).toEqual(before);
  });

  it("refuses a non-admin with the staff settings right any role or login wider than their own rights", async () => {
    auth.ctx = asLead();
    const staff = await import("@bms-carvolf/core/features/staff/actions");
    const before = await snapshot();
    const users = async () => (await db.select({ id: schema.user.id }).from(schema.user)).length;
    const userCount = await users();

    // Hand someone a role with rights the lead lacks (invoices create/edit): new staff, or an edit.
    expect(await staff.createStaff(form("Second Me", ids.acctRole, "9829012350"))).toMatchObject({ ok: false, fieldErrors: { roleId: [expect.stringMatching(/within your own rights/)] } });
    expect(await staff.updateStaff(ids.tech, form("Tech", ids.acctRole, "9829012347"))).toMatchObject({ ok: false, fieldErrors: { roleId: [expect.stringMatching(/within your own rights/)] } });
    // Get a set-password link for, and so the account of, someone with wider rights.
    expect((await staff.giveLoginAccess(ids.acct)).message).toMatch(/rights you don't have/);
    // Deactivate themselves through the edit form (setStaffStatus refuses it too).
    expect(await staff.updateStaff(ids.lead, { ...form("Lead", ids.leadRole, "9829012346"), status: "disabled" as const })).toMatchObject({
      ok: false,
      fieldErrors: { status: [expect.stringMatching(/deactivate yourself/)] },
    });

    expect(await snapshot()).toEqual(before);
    expect(await users()).toBe(userCount);
  });

  it("still lets the non-admin manage roles and people within their own rights", async () => {
    auth.ctx = asLead();
    const staff = await import("@bms-carvolf/core/features/staff/actions");
    const roles = await import("@bms-carvolf/core/features/staff/role-actions");
    expect((await roles.saveRole(ids.techRole, { permissions: { invoices: ["view"] } })).ok).toBe(true);
    expect((await staff.updateStaff(ids.tech, { ...form("Tech Kumar", ids.techRole, "9829012347") })).ok).toBe(true);
  });

  it("lets a Garage Admin do all of it", async () => {
    auth.ctx = asOwner();
    const staff = await import("@bms-carvolf/core/features/staff/actions");
    expect((await staff.updateStaff(ids.tech, form("Tech Kumar", ids.adminRole, "9829012347"))).ok).toBe(true);
    expect((await staff.setStaffStatus(ids.tech, "disabled")).ok).toBe(true);
  });
});
