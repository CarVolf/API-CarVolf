import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { eq } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "@bms-carvolf/database/schema";

/* Suppliers → Delete: removed outright without history, kept on record with history, refused with open POs. */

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

describe.skipIf(!url)("delete supplier (integration)", () => {
  const pool = new Pool({ connectionString: url, max: 1 });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  const stamp = Date.now().toString().slice(-8);
  const userId = `sup-${stamp}`;
  const ids = { garage: "", branch: "", part: "", fresh: "", used: "", busy: "", received: "" };

  const ctx = (rights: string[]) => ({
    user: { id: userId, name: "Store", email: `${userId}@example.test` },
    garage: { id: ids.garage, name: "Supplier Garage", code: `SUP${stamp}`, status: "active" },
    staff: { id: "00000000-0000-7000-8000-000000000001", name: "Store", roleKey: "store_keeper", roleName: "Store Keeper" },
    branch: { id: ids.branch, name: "Main", code: "MAIN" },
    access: { modules: ["inventory"], permissions: { inventory: rights } },
    support: false,
    supportGrant: null,
    platform: null,
  });

  const row = async (id: string) => (await db.select({ deletedAt: schema.supplier.deletedAt }).from(schema.supplier).where(eq(schema.supplier.id, id)))[0];

  beforeAll(async () => {
    await db.insert(schema.user).values({ id: userId, name: "Store", email: `${userId}@example.test` });
    const [g] = await db.insert(schema.garage).values({ code: `SUP${stamp}`, name: "Supplier Garage", status: "active" }).returning();
    ids.garage = g!.id;
    const [b] = await db.insert(schema.branch).values({ garageId: ids.garage, code: "MAIN", name: "Main", isPrimary: true }).returning();
    ids.branch = b!.id;
    const [p] = await db.insert(schema.part).values({ garageId: ids.garage, partNumber: "BP-1", name: "Brake pads — front", sellingPrice: 185000 }).returning();
    ids.part = p!.id;
    const sups = await db
      .insert(schema.supplier)
      .values([
        { garageId: ids.garage, name: "Fresh Spares", phone: "+919829011111" },
        { garageId: ids.garage, name: "Used Spares", phone: "+919829022222" },
        { garageId: ids.garage, name: "Busy Spares", phone: "+919829033333" },
        { garageId: ids.garage, name: "Walk-in Spares", phone: "+919829044444" },
      ])
      .returning();
    [ids.fresh, ids.used, ids.busy, ids.received] = sups.map((s) => s.id) as [string, string, string, string];
    await db.insert(schema.purchaseOrder).values([
      { garageId: ids.garage, branchId: ids.branch, supplierId: ids.used, number: `PO-${stamp}1`, status: "received" },
      { garageId: ids.garage, branchId: ids.branch, supplierId: ids.busy, number: `PO-${stamp}2`, status: "pending" },
    ]);
    await db.insert(schema.stockMovement).values({ garageId: ids.garage, branchId: ids.branch, partId: ids.part, quantity: "2", reason: "purchase_receipt", refType: "supplier", refId: ids.received });
  });

  afterAll(async () => {
    if (ids.garage) {
      await db.delete(schema.activityLog).where(eq(schema.activityLog.garageId, ids.garage));
      await db.delete(schema.stockMovement).where(eq(schema.stockMovement.garageId, ids.garage));
      await db.delete(schema.purchaseOrder).where(eq(schema.purchaseOrder.garageId, ids.garage));
      await db.delete(schema.garage).where(eq(schema.garage.id, ids.garage));
    }
    await db.delete(schema.user).where(eq(schema.user.id, userId));
    await pool.end();
    await (globalThis as { pool?: Pool }).pool?.end();
  });

  it("needs the inventory Delete right", async () => {
    auth.ctx = ctx(["view", "edit"]);
    const { deleteSupplier } = await import("@bms-carvolf/core/features/inventory/suppliers/actions");
    expect((await deleteSupplier(ids.fresh)).ok).toBe(false);
    expect(await row(ids.fresh)).toMatchObject({ deletedAt: null });
  });

  it("refuses while purchase orders are open", async () => {
    auth.ctx = ctx(["view", "delete"]);
    const { deleteSupplier } = await import("@bms-carvolf/core/features/inventory/suppliers/actions");
    expect((await deleteSupplier(ids.busy)).message).toMatch(/open purchase orders/);
    expect(await row(ids.busy)).toMatchObject({ deletedAt: null });
  });

  it("removes a supplier with no history, and keeps ones with past POs or Part In on record", async () => {
    auth.ctx = ctx(["view", "delete"]);
    const { deleteSupplier } = await import("@bms-carvolf/core/features/inventory/suppliers/actions");
    expect(await deleteSupplier(ids.fresh)).toMatchObject({ ok: true, message: "Fresh Spares deleted." });
    expect(await row(ids.fresh)).toBeUndefined();
    expect((await deleteSupplier(ids.used)).ok).toBe(true);
    expect((await row(ids.used))?.deletedAt).toBeInstanceOf(Date);
    expect((await deleteSupplier(ids.received)).ok).toBe(true);
    expect((await row(ids.received))?.deletedAt).toBeInstanceOf(Date);
    expect((await deleteSupplier(ids.used)).message).toMatch(/no longer exists/);
  });
});
