import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { and, eq, inArray } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "@bms-carvolf/database/schema";

/* Parts Catalogue bulk archive: selected parts or every part matching the list's filters. */

const url = process.env.TEST_DATABASE_URL;

const h = vi.hoisted(() => ({ ctx: null as unknown }));
vi.mock("@/server/auth/session", () => {
  class ForbiddenError extends Error {}
  const can = async (module: string, right: string) => {
    const c = h.ctx as { access?: { permissions: Record<string, string[]> } };
    if (!c?.access?.permissions[module]?.includes(right)) throw new ForbiddenError("You don't have access to this.");
    return c;
  };
  return { ForbiddenError, assertCan: can, requireModule: (m: string) => can(m, "view") };
});
vi.mock("next/cache", () => ({ updateTag: () => undefined, revalidateTag: () => undefined, revalidatePath: () => undefined, cacheTag: () => undefined, cacheLife: () => undefined }));

describe.skipIf(!url)("parts bulk archive (integration)", () => {
  const pool = new Pool({ connectionString: url, max: 2 });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  const stamp = Date.now().toString(36).toUpperCase();
  const userId = `pba-test-${stamp}`;
  let garageId = "";
  let otherGarageId = "";
  let branchId = "";
  const ids: Record<string, string> = {};

  let actions: typeof import("@/features/inventory/parts/actions");

  const asGarage = (rights: string[]) => {
    h.ctx = {
      user: { id: userId, name: "Store Keeper", email: `${userId}@example.test` },
      garage: { id: garageId, name: "Garage", code: "G", status: "active" },
      staff: { id: "00000000-0000-7000-8000-000000000002", name: "Store Keeper", roleKey: "store_keeper", roleName: "Store Keeper" },
      branch: { id: branchId, name: "Main", code: "M1" },
      branches: [],
      access: { modules: ["inventory"], permissions: { inventory: rights } },
      platform: null,
    };
  };
  const archivedOf = async (keys: string[]) => {
    const rows = await db.select({ id: schema.part.id, deletedAt: schema.part.deletedAt }).from(schema.part).where(inArray(schema.part.id, keys.map((k) => ids[k]!)));
    return Object.fromEntries(keys.map((k) => [k, rows.find((r) => r.id === ids[k])?.deletedAt != null]));
  };

  beforeAll(async () => {
    await db.insert(schema.user).values({ id: userId, name: "Store Keeper", email: `${userId}@example.test` });
    const [g] = await db.insert(schema.garage).values({ code: `PB${stamp}`, name: "Bulk Garage" }).returning();
    const [o] = await db.insert(schema.garage).values({ code: `PO${stamp}`, name: "Other Garage" }).returning();
    garageId = g!.id;
    otherGarageId = o!.id;
    const [b] = await db.insert(schema.branch).values({ garageId, code: "M1", name: "Main" }).returning();
    branchId = b!.id;
    const part = (gid: string, key: string, brand: string) =>
      db
        .insert(schema.part)
        .values({ garageId: gid, partNumber: `ZZ-${key}-${stamp}`, name: `ZZ ${key} ${stamp}`, brand, sellingPrice: 10000 })
        .returning({ id: schema.part.id })
        .then(([r]) => (ids[key] = r!.id));
    await part(garageId, "A", "Bosch");
    await part(garageId, "B", "Bosch");
    await part(garageId, "C", "Bosch");
    await part(garageId, "D", "Denso");
    await part(otherGarageId, "X", "Bosch");
    // C has stock reserved for an open job card: it can't be archived.
    await db.insert(schema.stockLevel).values({ garageId, partId: ids.C!, branchId, onHand: "4", reserved: "1" });
    actions = await import("@/features/inventory/parts/actions");
  });

  afterAll(async () => {
    for (const id of [garageId, otherGarageId].filter(Boolean)) {
      await db.delete(schema.activityLog).where(eq(schema.activityLog.garageId, id));
      await db.delete(schema.garage).where(eq(schema.garage.id, id));
    }
    await db.delete(schema.user).where(eq(schema.user.id, userId));
    await pool.end();
  });

  it("refuses without the delete right", async () => {
    asGarage(["view", "edit"]);
    const r = await actions.archiveParts({ ids: [ids.A!] });
    expect(r.ok).toBe(false);
    expect(await archivedOf(["A"])).toEqual({ A: false });
  });

  it("archives the selected parts, keeps reserved ones and ignores another garage's", async () => {
    asGarage(["view", "delete"]);
    const r = await actions.archiveParts({ ids: [ids.A!, ids.C!, ids.X!] });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.data).toEqual({ archived: 1, kept: 1 });
    expect(r.message).toContain("1 part not deleted");
    expect(await archivedOf(["A", "C", "X"])).toEqual({ A: true, C: false, X: false });
    const log = await db
      .select({ entityId: schema.activityLog.entityId })
      .from(schema.activityLog)
      .where(and(eq(schema.activityLog.garageId, garageId), eq(schema.activityLog.action, "archive")));
    expect(log.map((l) => l.entityId)).toEqual([ids.A]);
  });

  it("archives every part matching the search and filters", async () => {
    asGarage(["view", "delete"]);
    const r = await actions.archiveParts({ matching: { q: stamp, brand: "Bosch", stock: "not-a-filter" } });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.data).toEqual({ archived: 1, kept: 1 });
    // B matched; C is reserved; D is another brand; A was already archived; X is another garage's.
    expect(await archivedOf(["B", "C", "D", "X"])).toEqual({ B: true, C: false, D: false, X: false });
  });

  it("says so when nothing is left to archive", async () => {
    asGarage(["view", "delete"]);
    const r = await actions.archiveParts({ ids: [ids.A!] });
    expect(r.ok).toBe(false);
    expect(r.message).toContain("already deleted");
  });

  it("rejects an empty selection", async () => {
    asGarage(["view", "delete"]);
    const r = await actions.archiveParts({ ids: [] });
    expect(r.ok).toBe(false);
  });
});
