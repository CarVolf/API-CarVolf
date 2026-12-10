import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { eq } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "@bms-carvolf/database/schema";

/* Staff → Delete: a Garage Admin removes a staff member; their records keep the name. */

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
vi.mock("next/cache", () => ({ revalidatePath: () => undefined, cacheLife: () => undefined, cacheTag: () => undefined }));

describe.skipIf(!url)("delete staff (integration)", () => {
  const pool = new Pool({ connectionString: url, max: 1 });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  const stamp = Date.now().toString().slice(-8);
  const ownerUser = `del-o-${stamp}`;
  const memberUser = `del-m-${stamp}`;
  let garageId = "";
  let ownerId = "";
  let memberId = "";
  const ctx = (staffRights: string[]) => ({
    user: { id: ownerUser, name: "Owner", email: `${ownerUser}@example.test` },
    garage: { id: garageId, name: "Delete Garage", code: `DEL${stamp}`, status: "active" },
    staff: { id: ownerId, name: "Owner", roleKey: "garage_admin", roleName: "Garage Admin" },
    branch: null,
    access: { modules: ["staff"], permissions: { staff: staffRights } },
    support: false,
    supportGrant: null,
    platform: null,
  });

  beforeAll(async () => {
    await db.insert(schema.user).values([
      { id: ownerUser, name: "Owner", email: `${ownerUser}@example.test` },
      { id: memberUser, name: "Ravi", email: `${memberUser}@example.test` },
    ]);
    const [g] = await db.insert(schema.garage).values({ code: `DEL${stamp}`, name: "Delete Garage" }).returning();
    garageId = g!.id;
    const [admin] = await db.insert(schema.role).values({ garageId, key: "garage_admin", name: "Garage Admin", permissions: { staff: ["view", "edit", "delete", "settings"] } }).returning();
    const [tech] = await db.insert(schema.role).values({ garageId, key: "technician", name: "Technician", permissions: { job_sheets: ["view"] } }).returning();
    const [owner] = await db.insert(schema.staff).values({ garageId, employeeCode: "EMP-0001", name: "Owner", roleId: admin!.id, userId: ownerUser }).returning();
    const [member] = await db.insert(schema.staff).values({ garageId, employeeCode: "EMP-0002", name: "Ravi", roleId: tech!.id, userId: memberUser }).returning();
    ownerId = owner!.id;
    memberId = member!.id;
  });

  afterAll(async () => {
    if (garageId) {
      await db.delete(schema.activityLog).where(eq(schema.activityLog.garageId, garageId));
      await db.delete(schema.garage).where(eq(schema.garage.id, garageId));
    }
    await db.delete(schema.user).where(eq(schema.user.id, ownerUser));
    await db.delete(schema.user).where(eq(schema.user.id, memberUser));
    await pool.end();
    await (globalThis as { pool?: Pool }).pool?.end();
  });

  it("needs the staff Delete right", async () => {
    auth.ctx = ctx(["view", "edit"]);
    const { deleteStaff } = await import("@bms-carvolf/core/features/staff/actions");
    expect((await deleteStaff(memberId)).ok).toBe(false);
  });

  it("refuses to delete yourself", async () => {
    auth.ctx = ctx(["view", "edit", "delete", "settings"]);
    const { deleteStaff } = await import("@bms-carvolf/core/features/staff/actions");
    expect((await deleteStaff(ownerId)).message).toMatch(/yourself/);
  });

  it("soft-deletes the person, detaches their login and logs it", async () => {
    auth.ctx = ctx(["view", "edit", "delete", "settings"]);
    const { deleteStaff } = await import("@bms-carvolf/core/features/staff/actions");
    const r = await deleteStaff(memberId);
    expect(r.ok).toBe(true);
    const [row] = await db.select().from(schema.staff).where(eq(schema.staff.id, memberId));
    expect(row!.deletedAt).not.toBeNull();
    expect(row!.userId).toBeNull();
    expect(row!.name).toBe("Ravi");
    const logs = await db.select({ action: schema.activityLog.action }).from(schema.activityLog).where(eq(schema.activityLog.entityId, memberId));
    expect(logs.map((l) => l.action)).toContain("delete");
    expect((await deleteStaff(memberId)).ok).toBe(false);
  });
});
