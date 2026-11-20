import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { eq } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "@/server/db/schema";

/* Staff → a person → Permissions: saving per-person View / Edit / Delete. */

const url = process.env.TEST_DATABASE_URL;

const auth = vi.hoisted(() => ({ ctx: null as unknown }));
vi.mock("@/server/auth/session", () => {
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
vi.mock("next/cache", () => ({ revalidatePath: () => undefined, cacheLife: () => undefined, cacheTag: () => undefined }));

describe.skipIf(!url)("staff permissions (integration)", () => {
  const pool = new Pool({ connectionString: url, max: 1 });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  const stamp = Date.now().toString().slice(-8);
  const userId = `perm-${stamp}`;
  let garageId = "";
  let adminId = "";
  let advisorId = "";
  let ownerId = "";
  const ctx = (staffId: string, staffRights: string[]) => ({
    user: { id: userId, name: "Owner", email: `${userId}@example.test` },
    garage: { id: garageId, name: "Perm Garage", code: `PRM${stamp}`, status: "active" },
    staff: { id: staffId, name: "Owner", roleKey: "garage_admin", roleName: "Garage Admin" },
    branch: null,
    access: { modules: ["staff", "invoices"], permissions: { staff: staffRights } },
    support: false,
    platform: null,
  });

  beforeAll(async () => {
    await db.insert(schema.user).values({ id: userId, name: "Owner", email: `${userId}@example.test` });
    const [g] = await db.insert(schema.garage).values({ code: `PRM${stamp}`, name: "Perm Garage" }).returning();
    garageId = g!.id;
    const [admin] = await db.insert(schema.role).values({ garageId, key: "garage_admin", name: "Garage Admin", permissions: { staff: ["view", "edit", "settings"] } }).returning();
    const [advisor] = await db.insert(schema.role).values({ garageId, key: "service_advisor", name: "Service Advisor", permissions: { invoices: ["view", "create", "edit"] } }).returning();
    const [owner] = await db.insert(schema.staff).values({ garageId, employeeCode: "EMP-0001", name: "Owner", roleId: admin!.id }).returning();
    const [adv] = await db.insert(schema.staff).values({ garageId, employeeCode: "EMP-0002", name: "Asha", roleId: advisor!.id }).returning();
    adminId = admin!.id;
    ownerId = owner!.id;
    advisorId = adv!.id;
  });

  afterAll(async () => {
    if (garageId) {
      await db.delete(schema.activityLog).where(eq(schema.activityLog.garageId, garageId));
      await db.delete(schema.garage).where(eq(schema.garage.id, garageId));
    }
    await db.delete(schema.user).where(eq(schema.user.id, userId));
    await pool.end();
    await (globalThis as { pool?: Pool }).pool?.end();
  });

  const overridesOf = async (id: string) => (await db.select({ o: schema.staff.permissionOverrides }).from(schema.staff).where(eq(schema.staff.id, id)))[0]!.o;

  it("needs the staff Settings right", async () => {
    auth.ctx = ctx(ownerId, ["view", "edit"]);
    const { saveStaffPermissions } = await import("@/features/staff/permission-actions");
    expect((await saveStaffPermissions(advisorId, { invoices: ["view"] })).ok).toBe(false);
  });

  it("saves only the modules that differ from the role, and resets", async () => {
    auth.ctx = ctx(ownerId, ["view", "edit", "settings"]);
    const { saveStaffPermissions } = await import("@/features/staff/permission-actions");
    const r = await saveStaffPermissions(advisorId, { invoices: ["view", "edit"], customers: ["view", "delete"] });
    expect(r.ok).toBe(true);
    expect(await overridesOf(advisorId)).toEqual({ customers: ["view", "delete"] });
    expect((await saveStaffPermissions(advisorId, {})).ok).toBe(true);
    expect(await overridesOf(advisorId)).toBeNull();
  });

  it("refuses Garage Admins and your own record", async () => {
    auth.ctx = ctx(advisorId, ["view", "edit", "settings"]);
    const { saveStaffPermissions } = await import("@/features/staff/permission-actions");
    expect((await saveStaffPermissions(ownerId, { staff: [] })).message).toMatch(/Garage Admins/);
    expect((await saveStaffPermissions(advisorId, { invoices: [] })).message).toMatch(/your own/);
    expect(adminId).toBeTruthy();
  });
});
