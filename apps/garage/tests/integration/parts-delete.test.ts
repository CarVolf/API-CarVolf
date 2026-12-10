import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { and, eq, inArray } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "@bms-carvolf/database/schema";

/*
 * Parts Catalogue → Delete: parts go for good, with their stock ledger and purchase order lines;
 * one at a time, selected, or every part matching the list's filters.
 */

const url = process.env.TEST_DATABASE_URL;

const h = vi.hoisted(() => ({ ctx: null as unknown }));
vi.mock("@bms-carvolf/core/server/auth/session", () => {
  class ForbiddenError extends Error {}
  const can = async (module: string, right: string) => {
    const c = h.ctx as { access?: { permissions: Record<string, string[]> } };
    if (!c?.access?.permissions[module]?.includes(right)) throw new ForbiddenError("You don't have access to this.");
    return c;
  };
  return { ForbiddenError, assertCan: can, requireModule: (m: string) => can(m, "view") };
});
vi.mock("next/cache", () => ({ updateTag: () => undefined, revalidateTag: () => undefined, revalidatePath: () => undefined, cacheTag: () => undefined, cacheLife: () => undefined }));

describe.skipIf(!url)("parts delete (integration)", () => {
  const pool = new Pool({ connectionString: url, max: 2 });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  const stamp = Date.now().toString(36).toUpperCase();
  const userId = `pdel-test-${stamp}`;
  let garageId = "";
  let otherGarageId = "";
  let branchId = "";
  let poId = "";
  const ids: Record<string, string> = {};

  let actions: typeof import("@bms-carvolf/core/features/inventory/parts/actions");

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
  /** Which of these parts still exist. */
  const existing = async (keys: string[]) => {
    const rows = await db.select({ id: schema.part.id }).from(schema.part).where(inArray(schema.part.id, keys.map((k) => ids[k]!)));
    return Object.fromEntries(keys.map((k) => [k, rows.some((r) => r.id === ids[k])]));
  };

  beforeAll(async () => {
    await db.insert(schema.user).values({ id: userId, name: "Store Keeper", email: `${userId}@example.test` });
    const [g] = await db.insert(schema.garage).values({ code: `PD${stamp}`, name: "Delete Garage" }).returning();
    const [o] = await db.insert(schema.garage).values({ code: `PE${stamp}`, name: "Other Garage" }).returning();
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
    await part(garageId, "E", "Lumax");
    await part(otherGarageId, "X", "Bosch");
    // A has stock history and sits on a purchase order with D.
    await db.insert(schema.stockLevel).values({ garageId, partId: ids.A!, branchId, onHand: "3" });
    await db.insert(schema.stockMovement).values({ garageId, branchId, partId: ids.A!, quantity: "3", reason: "opening" });
    const [s] = await db.insert(schema.supplier).values({ garageId, name: "Pune Auto Spares" }).returning();
    const [po] = await db
      .insert(schema.purchaseOrder)
      .values({ garageId, branchId, supplierId: s!.id, number: `PO-${stamp}`, subtotal: 30000, taxTotal: 5400, total: 35400 })
      .returning();
    poId = po!.id;
    await db.insert(schema.purchaseOrderLine).values([
      { purchaseOrderId: poId, partId: ids.A!, quantityOrdered: "2", unitCost: 10000, taxRate: 1800 },
      { purchaseOrderId: poId, partId: ids.D!, quantityOrdered: "1", unitCost: 10000, taxRate: 1800 },
    ]);
    // C has stock reserved for an open job card: it can't be deleted.
    await db.insert(schema.stockLevel).values({ garageId, partId: ids.C!, branchId, onHand: "4", reserved: "1" });
    // E is on an open job card, waiting for stock (nothing reserved yet): it can't be deleted.
    const [c] = await db.insert(schema.customer).values({ garageId, code: "CU-0001", name: "Ritu Mittal", phone: "+919836232582" }).returning();
    const [v] = await db
      .insert(schema.vehicle)
      .values({ garageId, customerId: c!.id, make: "Kia", model: "Seltos", registrationNo: "RJ-14-LN-1352", registrationKey: `RJ14LN${stamp}`, qrToken: `qr-pd-${stamp}` })
      .returning();
    const [job] = await db.insert(schema.job).values({ garageId, branchId, jobNumber: `PD_${stamp}_1`, customerId: c!.id, vehicleId: v!.id }).returning();
    const [wo] = await db.insert(schema.workOrder).values({ garageId, jobId: job!.id, number: `PD_${stamp}_1`, status: "awaiting_parts" }).returning();
    await db.insert(schema.workOrderLine).values({
      workOrderId: wo!.id,
      kind: "part",
      partId: ids.E!,
      description: "Headlamp bulb",
      availability: "pending",
      unitPrice: 50000,
      taxableAmount: 50000,
      total: 50000,
    });
    actions = await import("@bms-carvolf/core/features/inventory/parts/actions");
  });

  afterAll(async () => {
    for (const id of [garageId, otherGarageId].filter(Boolean)) {
      await db.delete(schema.activityLog).where(eq(schema.activityLog.garageId, id));
      await db.delete(schema.purchaseOrder).where(eq(schema.purchaseOrder.garageId, id));
      await db.delete(schema.job).where(eq(schema.job.garageId, id));
      await db.delete(schema.vehicle).where(eq(schema.vehicle.garageId, id));
      await db.delete(schema.customer).where(eq(schema.customer.garageId, id));
      await db.delete(schema.stockMovement).where(eq(schema.stockMovement.garageId, id));
      await db.delete(schema.part).where(eq(schema.part.garageId, id));
      await db.delete(schema.garage).where(eq(schema.garage.id, id));
    }
    await db.delete(schema.user).where(eq(schema.user.id, userId));
    await pool.end();
  });

  it("refuses without the delete right", async () => {
    asGarage(["view", "edit"]);
    const r = await actions.deleteParts({ ids: [ids.A!] });
    expect(r.ok).toBe(false);
    expect(await existing(["A"])).toEqual({ A: true });
  });

  it("deletes a part with its ledger and purchase order lines, and recomputes the order", async () => {
    asGarage(["view", "delete"]);
    const r = await actions.deletePart(ids.A!);
    expect(r.ok).toBe(true);
    expect(await existing(["A"])).toEqual({ A: false });
    expect(await db.select().from(schema.stockMovement).where(eq(schema.stockMovement.partId, ids.A!))).toHaveLength(0);
    expect(await db.select().from(schema.stockLevel).where(eq(schema.stockLevel.partId, ids.A!))).toHaveLength(0);
    const lines = await db.select({ partId: schema.purchaseOrderLine.partId }).from(schema.purchaseOrderLine).where(eq(schema.purchaseOrderLine.purchaseOrderId, poId));
    expect(lines.map((l) => l.partId)).toEqual([ids.D]);
    const [po] = await db.select().from(schema.purchaseOrder).where(eq(schema.purchaseOrder.id, poId));
    expect(po).toMatchObject({ subtotal: 10000, taxTotal: 1800, total: 11800, rowVersion: 1 });
    const log = await db
      .select({ entityId: schema.activityLog.entityId })
      .from(schema.activityLog)
      .where(and(eq(schema.activityLog.garageId, garageId), eq(schema.activityLog.action, "delete")));
    expect(log.map((l) => l.entityId)).toContain(ids.A);
  });

  it("keeps a part an open job card is waiting for, with nothing reserved", async () => {
    asGarage(["view", "delete"]);
    const r = await actions.deletePart(ids.E!);
    expect(r.ok).toBe(false);
    expect(r.message).toContain("open job cards");
    expect(await existing(["E"])).toEqual({ E: true });
  });

  it("keeps the deleted part's row in the activity log", async () => {
    const [entry] = await db
      .select({ before: schema.activityLog.before })
      .from(schema.activityLog)
      .where(and(eq(schema.activityLog.garageId, garageId), eq(schema.activityLog.entityId, ids.A!)));
    expect(entry?.before).toMatchObject({ partNumber: `ZZ-A-${stamp}`, brand: "Bosch" });
  });

  it("keeps a part with reserved stock and ignores another garage's", async () => {
    asGarage(["view", "delete"]);
    expect((await actions.deletePart(ids.C!)).ok).toBe(false);
    const r = await actions.deleteParts({ ids: [ids.C!, ids.X!] });
    expect(r.ok).toBe(false);
    expect(r.message).toContain("1 part not deleted");
    expect(await existing(["C", "X"])).toEqual({ C: true, X: true });
  });

  it("deletes every part matching the search and filters", async () => {
    asGarage(["view", "delete"]);
    const r = await actions.deleteParts({ matching: { q: stamp, brand: "Bosch", stock: "not-a-filter" } });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.data).toEqual({ deleted: 1, kept: 1 });
    // B matched; C is reserved; D is another brand; X is another garage's.
    expect(await existing(["B", "C", "D", "X"])).toEqual({ B: false, C: true, D: true, X: true });
  });

  it("says so when the parts are already gone, and rejects an empty selection", async () => {
    asGarage(["view", "delete"]);
    const r = await actions.deleteParts({ ids: [ids.B!] });
    expect(r.ok).toBe(false);
    expect(r.message).toContain("already deleted");
    expect((await actions.deleteParts({ ids: [] })).ok).toBe(false);
  });
});
