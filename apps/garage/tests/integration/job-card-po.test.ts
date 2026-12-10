import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { and, asc, eq, inArray } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "@bms-carvolf/database/schema";
import { adjustStock } from "@bms-carvolf/core/server/inventory/stock";
import { toMilli } from "@bms-carvolf/core/lib/quantity";
import { checkInVehicle, type ServiceActor } from "@bms-carvolf/core/features/jobs/service";
import { addWorkOrderLines, createWorkOrder, syncWorkOrderLines } from "@bms-carvolf/core/features/job-sheets/service";
import { returnSheetWithoutRepair } from "@bms-carvolf/core/features/job-sheets/workflow";
import { placePurchaseOrder } from "@bms-carvolf/core/features/inventory/purchase-orders/service";
import { getVehicleOption } from "@bms-carvolf/core/features/check-in/queries";
import { lineCatalogue } from "@bms-carvolf/core/features/estimates/queries";
// Cached readers run uncached here; tags are cleared as no-ops.
vi.mock("next/cache", () => ({ revalidatePath: () => undefined, revalidateTag: () => undefined, updateTag: () => undefined, cacheLife: () => undefined, cacheTag: () => undefined }));

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("job card purchase orders and part fitment (integration)", () => {
  const pool = new Pool({ connectionString: url, max: 1 });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  const stamp = Date.now().toString().slice(-8);
  const userId = `jcpo-test-${stamp}`;
  let garageId = "";
  let branchId = "";
  let vehicleId = "";
  let makeId = "";
  let swift = "";
  let creta = "";
  let pads = "";
  let oil = "";
  let filter = "";
  let woId = "";
  let jobId = "";
  let ctx: ServiceActor;

  const posOf = () =>
    db.select().from(schema.purchaseOrder).where(eq(schema.purchaseOrder.workOrderId, woId)).orderBy(asc(schema.purchaseOrder.createdAt), asc(schema.purchaseOrder.number));
  const linesOf = async (poId: string) =>
    (await db.select().from(schema.purchaseOrderLine).where(eq(schema.purchaseOrderLine.purchaseOrderId, poId)))
      .map((l) => ({ partId: l.partId, qty: toMilli(l.quantityOrdered), unitCost: l.unitCost }))
      .sort((a, b) => a.partId.localeCompare(b.partId));
  const events = async (type: string) => db.select().from(schema.jobEvent).where(and(eq(schema.jobEvent.jobId, jobId), eq(schema.jobEvent.type, type)));
  const partLine = (partId: string, description: string, quantity: string) => ({ kind: "part" as const, partId, description, quantity, unitPrice: 500_00, taxRate: 1800 });

  beforeAll(async () => {
    await db.insert(schema.user).values({ id: userId, name: "Service Advisor", email: `${userId}@example.test` });
    const [g] = await db.insert(schema.garage).values({ code: `JCP${stamp}`, name: "PO Test Garage" }).returning();
    garageId = g!.id;
    const [b] = await db.insert(schema.branch).values({ garageId, code: "T1", name: "Test Branch" }).returning();
    branchId = b!.id;
    const [make] = await db.insert(schema.vehicleMake).values({ name: `Test Maruti ${stamp}`, segment: "mass_market" }).returning();
    makeId = make!.id;
    const [m1, m2] = await db.insert(schema.vehicleModel).values([{ makeId, name: "Swift" }, { makeId, name: "Creta" }]).returning();
    swift = m1!.id;
    creta = m2!.id;
    const [variant] = await db.insert(schema.vehicleVariant).values({ modelId: swift, name: "VXi", fuel: "petrol", transmission: "manual" }).returning();
    const [c] = await db.insert(schema.customer).values({ garageId, code: "CU-0001", name: "Anil Deshmukh", phone: "+919822054321" }).returning();
    const [v] = await db
      .insert(schema.vehicle)
      .values({ garageId, customerId: c!.id, variantId: variant!.id, make: "Maruti", model: "Swift", variant: "VXi", registrationNo: "MH-14-CD-2211", registrationKey: "MH14CD2211", qrToken: `qr-jcpo-${stamp}` })
      .returning();
    vehicleId = v!.id;
    const [p1, p2, p3] = await db
      .insert(schema.part)
      .values([
        { garageId, partNumber: "BP-SW-1", name: "Brake pads — front", sellingPrice: 1450_00, purchasePrice: 980_00 },
        { garageId, partNumber: "EO-5W30", name: "Engine Oil 5W-30", unit: "litre", sellingPrice: 520_00, purchasePrice: 400_00, isUniversal: true },
        { garageId, partNumber: "AF-CRETA", name: "Air filter — Creta", sellingPrice: 650_00, purchasePrice: 420_00 },
      ])
      .returning();
    pads = p1!.id;
    oil = p2!.id;
    filter = p3!.id;
    await db.insert(schema.partCompatibility).values([
      { partId: pads, vehicleModelId: swift },
      { partId: filter, vehicleModelId: creta },
    ]);
    await db.insert(schema.supplier).values({ garageId, name: "Pune Auto Spares", phone: "+919876543210", isDefault: true });
    ctx = {
      user: { id: userId, name: "Service Advisor", email: `${userId}@example.test` },
      garage: { id: garageId, name: g!.name, code: g!.code, status: "active" },
      staff: { id: "00000000-0000-7000-8000-000000000000", name: "Service Advisor", roleKey: null, roleName: "Service Advisor" },
    };
    await db.transaction((tx) => adjustStock(tx, { garageId, branchId, partId: pads, userId }, { quantity: "5", reason: "opening" }));
    const j = await db.transaction((tx) => checkInVehicle(tx, ctx, { branchId, customerId: c!.id, vehicleId, source: "walk_in", complaint: "Brake noise", odometerIn: 30100 }));
    jobId = j.id;
  });

  afterAll(async () => {
    if (garageId) {
      await db.delete(schema.purchaseOrder).where(eq(schema.purchaseOrder.garageId, garageId));
      await db.delete(schema.job).where(eq(schema.job.garageId, garageId));
      await db.delete(schema.stockMovement).where(eq(schema.stockMovement.garageId, garageId));
      await db.delete(schema.garage).where(eq(schema.garage.id, garageId));
    }
    if (makeId) {
      await db.delete(schema.vehicleVariant).where(inArray(schema.vehicleVariant.modelId, [swift, creta]));
      await db.delete(schema.vehicleModel).where(eq(schema.vehicleModel.makeId, makeId));
      await db.delete(schema.vehicleMake).where(eq(schema.vehicleMake.id, makeId));
    }
    await db.delete(schema.user).where(eq(schema.user.id, userId));
    await pool.end();
  });

  it("raises one draft PO with the job card for every stocked part, in stock or not", async () => {
    const wo = await db.transaction((tx) =>
      createWorkOrder(tx, ctx, { jobId, source: "manual", tasks: [], lines: [partLine(pads, "Brake pads — front", "2"), partLine(oil, "Engine Oil 5W-30", "1")] }),
    );
    woId = wo.id;
    const pos = await posOf();
    expect(pos).toHaveLength(1);
    expect(pos[0]).toMatchObject({ status: "draft", branchId });
    expect(await linesOf(pos[0]!.id)).toEqual(
      [
        { partId: pads, qty: 2000, unitCost: 980_00 },
        { partId: oil, qty: 1000, unitCost: 400_00 },
      ].sort((a, b) => a.partId.localeCompare(b.partId)),
    );
    expect(await events("po_raised")).toHaveLength(1);
  });

  it("keeps the draft in step with an estimate re-sync, keeping the supplier's unit cost", async () => {
    const [draft] = await posOf();
    await db.update(schema.purchaseOrderLine).set({ unitCost: 900_00 }).where(and(eq(schema.purchaseOrderLine.purchaseOrderId, draft!.id), eq(schema.purchaseOrderLine.partId, pads)));
    // The approved estimate has 3 pads and no oil.
    await db.transaction((tx) => syncWorkOrderLines(tx, ctx, woId, [partLine(pads, "Brake pads — front", "3")]));
    const pos = await posOf();
    expect(pos).toHaveLength(1);
    expect(pos[0]!.supplierId).toBe(draft!.supplierId);
    expect(await linesOf(draft!.id)).toEqual([{ partId: pads, qty: 3000, unitCost: 900_00 }]);
    expect(await events("po_updated")).toHaveLength(1);
  });

  it("counts a placed PO as ordered: a new part goes on a fresh draft", async () => {
    const [placed] = await posOf();
    await db.transaction((tx) => placePurchaseOrder(tx, ctx, placed!.id));
    await db.transaction((tx) => addWorkOrderLines(tx, ctx, woId, { lines: [partLine(oil, "Engine Oil 5W-30", "2")] }));
    const pos = await posOf();
    expect(pos.map((p) => p.status)).toEqual(["pending", "draft"]);
    expect(await linesOf(pos[1]!.id)).toEqual([{ partId: oil, qty: 2000, unitCost: 400_00 }]);
  });

  it("RWR cancels the draft and leaves the placed PO to restock the shelf", async () => {
    await db.transaction((tx) => returnSheetWithoutRepair(tx, ctx, woId, { reason: "cost_too_high" }));
    const pos = await posOf();
    expect(pos.map((p) => p.status)).toEqual(["pending", "cancelled"]);
    expect(await events("po_cancelled")).toHaveLength(1);
  });

  it("gives the picker the vehicle's model and each part's fitment", async () => {
    const option = await getVehicleOption(garageId, vehicleId);
    expect(option?.modelId).toBe(swift);
    const catalogue = await lineCatalogue(garageId, branchId);
    const byId = new Map(catalogue.parts.map((p) => [p.id, p]));
    expect(byId.get(pads)).toMatchObject({ isUniversal: false, modelIds: [swift] });
    expect(byId.get(oil)).toMatchObject({ isUniversal: true, modelIds: [] });
    expect(byId.get(filter)).toMatchObject({ modelIds: [creta] });
  });
});
