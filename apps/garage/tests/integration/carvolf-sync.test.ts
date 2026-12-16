import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { and, eq } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "@bms-carvolf/database/schema";
import { ROLE_TEMPLATES } from "@bms-carvolf/config/role-templates";

/*
 * Settings → Sync With CarVolf: Add Missing Roles and Add Missing Tax Rates only add what the
 * garage lacks, never change its own copies, and follow the role-rights rule (only a Garage Admin
 * adds a role with rights beyond their own).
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

const ALL = ["view", "create", "edit", "delete", "export", "settings"];

describe.skipIf(!url)("Sync With CarVolf (integration)", () => {
  const pool = new Pool({ connectionString: url, max: 1 });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  const stamp = Date.now().toString().slice(-8);
  const userId = `sync-${stamp}`;
  let garageId = "";

  let actions: typeof import("@bms-carvolf/core/features/settings/carvolf-sync-actions");
  let queries: typeof import("@bms-carvolf/core/features/settings/carvolf-sync");

  const as = (roleKey: string, permissions: Record<string, string[]>) =>
    (auth.ctx = {
      user: { id: userId, name: "Owner", email: `${userId}@example.test` },
      garage: { id: garageId, name: "Sync Garage", code: `SYN${stamp}`, status: "active" },
      staff: { id: "00000000-0000-7000-8000-000000000000", name: "Owner", roleKey, roleName: roleKey },
      access: { modules: Object.keys(permissions), permissions },
      support: false,
      supportGrant: null,
      platform: null,
    });
  const roles = () => db.select({ key: schema.role.key, permissions: schema.role.permissions }).from(schema.role).where(eq(schema.role.garageId, garageId));
  const rates = () => db.select().from(schema.taxRate).where(eq(schema.taxRate.garageId, garageId));

  beforeAll(async () => {
    actions = await import("@bms-carvolf/core/features/settings/carvolf-sync-actions");
    queries = await import("@bms-carvolf/core/features/settings/carvolf-sync");
    await db.insert(schema.user).values({ id: userId, name: "Owner", email: `${userId}@example.test` });
    const [g] = await db.insert(schema.garage).values({ code: `SYN${stamp}`, name: "Sync Garage" }).returning();
    garageId = g!.id;
    // An older garage: Admin (rights edited), Technician; no CCO, Inventory Manager, etc.
    const admin = ROLE_TEMPLATES.find((t) => t.key === "garage_admin")!;
    const tech = ROLE_TEMPLATES.find((t) => t.key === "technician")!;
    await db.insert(schema.role).values([
      { garageId, key: admin.key, name: admin.name, isSystem: true, permissions: admin.permissions as Record<string, string[]> },
      { garageId, key: tech.key, name: tech.name, isSystem: true, permissions: { job_sheets: ["view"] } },
    ]);
    // Its own Spare Parts rate (12%, the default), different from CarVolf's.
    await db.insert(schema.taxRate).values({ garageId, category: "spare parts", hsnSac: "8708", rate: 1200, isDefault: true });
  });

  afterAll(async () => {
    if (garageId) {
      await db.delete(schema.activityLog).where(eq(schema.activityLog.garageId, garageId));
      await db.delete(schema.staff).where(eq(schema.staff.garageId, garageId));
      await db.delete(schema.garage).where(eq(schema.garage.id, garageId));
    }
    await db.delete(schema.user).where(eq(schema.user.id, userId));
    await pool.end();
    await (globalThis as { pool?: Pool }).pool?.end();
  });

  it("reports what's missing and what differs", async () => {
    const s = await queries.carVolfSync(garageId);
    expect(s.roles.missing).toEqual(["General Manager", "Bodyshop Technician", "Inventory Manager", "CCO"]);
    expect(s.roles.changed).toEqual(["Technician"]);
    expect(s.taxRates.missing).not.toContain("Spare Parts");
    expect(s.taxRates.missing.length).toBe(s.taxRates.defaults - 1);
  });

  it("lets only a Garage Admin add roles with rights beyond their own", async () => {
    as("people_lead", { staff: ALL });
    const refused = await actions.addMissingDefaultRoles();
    expect(refused).toMatchObject({ ok: false });
    expect((await roles()).map((r) => r.key).sort()).toEqual(["garage_admin", "technician"]);

    as("garage_admin", { staff: ALL, settings: ALL });
    const r = await actions.addMissingDefaultRoles();
    expect(r).toMatchObject({ ok: true, data: { added: ["General Manager", "Bodyshop Technician", "Inventory Manager", "CCO"] } });
    const after = await roles();
    expect(after.map((x) => x.key).sort()).toEqual(ROLE_TEMPLATES.map((t) => t.key).sort());
    // The garage's edited Technician stays as it was.
    expect(after.find((x) => x.key === "technician")!.permissions).toEqual({ job_sheets: ["view"] });

    expect(await actions.addMissingDefaultRoles()).toMatchObject({ ok: true, message: "You already have every default role." });
  });

  it("lets a Garage Admin delete a default role nobody holds, and Sync offers it again", async () => {
    const roleActions = await import("@bms-carvolf/core/features/staff/role-actions");
    const idOf = async (key: string) => (await db.select({ id: schema.role.id }).from(schema.role).where(and(eq(schema.role.garageId, garageId), eq(schema.role.key, key))))[0]!.id;

    as("people_lead", { staff: ALL });
    expect(await roleActions.deleteRole(await idOf("bodyshop_technician"))).toMatchObject({ ok: false, message: "Only a Garage Admin can delete a default role." });

    as("garage_admin", { staff: ALL, settings: ALL });
    expect(await roleActions.deleteRole(await idOf("garage_admin"))).toMatchObject({ ok: false });
    expect(await roleActions.deleteRole(await idOf("bodyshop_technician"))).toMatchObject({ ok: true });
    expect((await roles()).map((r) => r.key)).not.toContain("bodyshop_technician");
    expect((await queries.carVolfSync(garageId)).roles.missing).toEqual(["Bodyshop Technician"]);

    // Held by someone: refused, whoever asks.
    await db.insert(schema.staff).values({ garageId, roleId: await idOf("cco"), employeeCode: "EMP-0001", name: "Pooja Verma" });
    expect(await roleActions.deleteRole(await idOf("cco"))).toMatchObject({ ok: false });
  });

  it("adds only the tax categories the garage lacks, keeping its own default", async () => {
    as("garage_admin", { settings: ["view"] });
    expect(await actions.addMissingTaxRates()).toMatchObject({ ok: false });

    as("garage_admin", { staff: ALL, settings: ALL });
    const r = await actions.addMissingTaxRates();
    expect(r.ok).toBe(true);
    const all = await rates();
    const spare = all.filter((x) => x.category.toLowerCase() === "spare parts");
    expect(spare).toHaveLength(1);
    expect(spare[0]).toMatchObject({ rate: 1200, isDefault: true });
    expect(all.filter((x) => x.isDefault)).toHaveLength(1);
    expect((await queries.carVolfSync(garageId)).taxRates.missing).toEqual([]);

    const log = await db
      .select({ summary: schema.activityLog.summary })
      .from(schema.activityLog)
      .where(and(eq(schema.activityLog.garageId, garageId), eq(schema.activityLog.entityType, "tax_rate")));
    expect(log).toHaveLength(1);
  });
});
