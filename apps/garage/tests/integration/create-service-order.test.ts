import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { asc, eq } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "@/server/db/schema";
import { adjustStock, readLevel } from "@/server/inventory/stock";
import { toMilli } from "@/lib/quantity";
import { createServiceOrder } from "@/features/job-sheets/actions";
import type { CreateServiceOrderInput } from "@/features/job-sheets/create-schema";

/*
 * Create Job Card (one page): the visit and its Job Card with lines in one
 * transaction, priced like an estimate, with parts reserved.
 */

const url = process.env.TEST_DATABASE_URL;

const auth = vi.hoisted(() => ({ ctx: null as unknown, rights: new Set<string>() }));
vi.mock("@/server/auth/session", () => {
  class ForbiddenError extends Error {
    constructor(message = "You don't have permission to do that.") {
      super(message);
      this.name = "ForbiddenError";
    }
  }
  return {
    ForbiddenError,
    assertCan: async (module: string, right: string) => {
      if (!auth.ctx || !auth.rights.has(`${module}.${right}`)) throw new ForbiddenError();
      return auth.ctx;
    },
  };
});

describe.skipIf(!url)("create job card (integration)", () => {
  const pool = new Pool({ connectionString: url, max: 1 });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  const stamp = Date.now().toString().slice(-8);
  const userId = `cso-${stamp}`;
  let garageId = "";
  let branchId = "";
  let oil = "";
  let vehicleIds: string[] = [];

  const base = (vehicleId: string): CreateServiceOrderInput => ({
    vehicleId,
    odometerIn: "45,210",
    fuelIn: "half",
    source: "walk_in",
    complaint: "Periodic service. Front brakes squeal.",
    advisorStaffId: "",
    engineerStaffId: "",
    expectedDate: "2026-12-01",
    allowSecondOpenJob: false,
    services: [{ custom: true, garageServiceId: "", description: "Periodic service", minutes: "90", unitPrice: "2000", taxRate: "1800" }],
    parts: [{ partId: oil, description: "Engine Oil 5W-30", quantity: "4", unitPrice: "500", taxRate: "1800" }],
    charges: [{ kind: "labour", description: "Brake cleaning", unitPrice: "1000", taxRate: "1800" }],
    discountMode: "percent",
    discountValue: "10",
    withGst: true,
    notes: "Keep the old brake pads.",
  });

  beforeAll(async () => {
    await db.insert(schema.user).values({ id: userId, name: "Front Desk", email: `${userId}@example.test` });
    const [g] = await db.insert(schema.garage).values({ code: `CSO${stamp}`, name: "Create Order Test Garage" }).returning();
    garageId = g!.id;
    const [b] = await db.insert(schema.branch).values({ garageId, code: "T1", name: "Test Branch" }).returning();
    branchId = b!.id;
    const [c] = await db.insert(schema.customer).values({ garageId, code: "CU-0001", name: "Rahul Sharma", phone: "+919820125533" }).returning();
    const vs = await db
      .insert(schema.vehicle)
      .values([
        { garageId, customerId: c!.id, make: "Honda", model: "City", registrationNo: "MH-02-AB-1122", registrationKey: "MH02AB1122", qrToken: `qr-cso-${stamp}-1` },
        { garageId, customerId: c!.id, make: "Maruti", model: "Swift", registrationNo: "MH-12-CD-5678", registrationKey: "MH12CD5678", qrToken: `qr-cso-${stamp}-2` },
      ])
      .returning();
    vehicleIds = vs.map((v) => v.id);
    const [p] = await db.insert(schema.part).values({ garageId, partNumber: "EO-5W30", name: "Engine Oil 5W-30", unit: "litre", sellingPrice: 500_00, purchasePrice: 400_00, taxRate: 1800 }).returning();
    oil = p!.id;
    await db.transaction((tx) => adjustStock(tx, { garageId, branchId, partId: oil, userId }, { quantity: "10", reason: "opening" }));
    auth.ctx = {
      user: { id: userId, name: "Front Desk", email: `${userId}@example.test` },
      garage: { id: garageId, name: g!.name, code: g!.code, status: "active" },
      staff: { id: "00000000-0000-7000-8000-000000000000", name: "Front Desk", roleKey: null, roleName: "Front Desk" },
      branch: { id: branchId, name: "Test Branch", code: "T1" },
      branches: [{ id: branchId, name: "Test Branch", code: "T1", isPrimary: true }],
      memberships: [],
      platform: null,
      access: { modules: ["job_sheets"], permissions: { job_sheets: ["view", "create"] } },
    };
  });

  afterAll(async () => {
    if (garageId) {
      await db.delete(schema.job).where(eq(schema.job.garageId, garageId));
      await db.delete(schema.stockMovement).where(eq(schema.stockMovement.garageId, garageId));
      await db.delete(schema.activityLog).where(eq(schema.activityLog.garageId, garageId));
      await db.delete(schema.garage).where(eq(schema.garage.id, garageId));
    }
    await db.delete(schema.user).where(eq(schema.user.id, userId));
    await pool.end();
    await (globalThis as { pool?: Pool }).pool?.end();
  });

  it("needs the Job Cards create right", async () => {
    auth.rights = new Set(["job_sheets.view"]);
    const r = await createServiceOrder(base(vehicleIds[0]!));
    expect(r.ok).toBe(false);
  });

  it("opens the visit and the Job Card with priced lines, tasks and reserved parts", async () => {
    auth.rights = new Set(["job_sheets.create"]);
    const r = await createServiceOrder(base(vehicleIds[0]!));
    expect(r.ok).toBe(true);
    if (!r.ok || "openJob" in r.data) throw new Error("expected a new Job Card");

    const [wo] = await db.select().from(schema.workOrder).where(eq(schema.workOrder.id, r.data.id));
    expect(wo).toMatchObject({ source: "manual", garageId });
    expect(wo!.instructions).toContain("Keep the old brake pads.");
    expect(wo!.expectedDeliveryAt).not.toBeNull();
    const [j] = await db.select().from(schema.job).where(eq(schema.job.id, wo!.jobId));
    expect(j).toMatchObject({ stage: "in_service", odometerIn: 45_210, fuelIn: "half" });
    // Job cards have their own JC series; the Job ID stays the garage code + number.
    expect(wo!.number).toMatch(/^JC-\d{4}$/);
    expect(j!.jobNumber).toMatch(/_\d{4}$/);
    // The km received becomes the vehicle's saved reading, and the next visit's picker starts from it.
    const [veh] = await db.select({ km: schema.vehicle.odometerKm }).from(schema.vehicle).where(eq(schema.vehicle.id, vehicleIds[0]!));
    expect(veh!.km).toBe(45_210);
    const { getVehicleOption } = await import("@/features/check-in/queries");
    expect((await getVehicleOption(garageId, vehicleIds[0]!))?.lastOdometerKm).toBe(45_210);

    const lines = await db.select().from(schema.workOrderLine).where(eq(schema.workOrderLine.workOrderId, wo!.id)).orderBy(asc(schema.workOrderLine.sortOrder));
    expect(lines.map((l) => l.kind)).toEqual(["service", "part", "labour"]);
    // 10% of ₹5,000 spread over the lines: ₹200 + ₹200 + ₹100.
    expect(lines.map((l) => l.discount)).toEqual([200_00, 200_00, 100_00]);
    expect(lines.every((l) => l.taxRate === 1800)).toBe(true);
    const part = lines.find((l) => l.kind === "part")!;
    expect(part.availability).toBe("reserved");
    const level = await db.transaction((tx) => readLevel(tx, { garageId, branchId, partId: oil }));
    expect(toMilli(level.reserved)).toBe(4000);

    const tasks = await db.select().from(schema.workOrderTask).where(eq(schema.workOrderTask.workOrderId, wo!.id)).orderBy(asc(schema.workOrderTask.sortOrder));
    expect(tasks.map((t) => t.title)).toEqual(["Periodic service", "Brake cleaning"]);
  });

  it("warns about an open job, then charges 0% GST when created without GST", async () => {
    auth.rights = new Set(["job_sheets.create"]);
    const again = await createServiceOrder(base(vehicleIds[0]!));
    expect(again.ok && "openJob" in again.data).toBe(true);

    const r = await createServiceOrder({ ...base(vehicleIds[1]!), withGst: false, parts: [], discountValue: "" });
    if (!r.ok || "openJob" in r.data) throw new Error("expected a new Job Card");
    const lines = await db.select().from(schema.workOrderLine).where(eq(schema.workOrderLine.workOrderId, r.data.id));
    expect(lines.map((l) => l.taxRate)).toEqual([0, 0]);
  });

  it("refuses duplicate lines and a part from another garage's catalogue", async () => {
    auth.rights = new Set(["job_sheets.create"]);
    const dup = await createServiceOrder({ ...base(vehicleIds[1]!), allowSecondOpenJob: true, parts: [base("x").parts[0]!, base("x").parts[0]!] });
    expect(dup.ok).toBe(false);
    if (!dup.ok) expect(JSON.stringify(dup.fieldErrors)).toMatch(/already on the Job Card/);

    const foreign = await createServiceOrder({ ...base(vehicleIds[1]!), allowSecondOpenJob: true, parts: [{ ...base("x").parts[0]!, partId: "00000000-0000-7000-8000-000000000001" }] });
    expect(foreign.ok).toBe(false);
  });

  it("Super Admin delete removes a Job Card and gives its reserved parts back", async () => {
    auth.rights = new Set(["job_sheets.create"]);
    const r = await createServiceOrder({ ...base(vehicleIds[1]!), allowSecondOpenJob: true, services: [], charges: [], discountValue: "" });
    if (!r.ok || "openJob" in r.data) throw new Error(JSON.stringify(r));
    const woId = r.data.id;
    const [held] = await db.select().from(schema.stockLevel).where(eq(schema.stockLevel.partId, oil));
    const { eraseServiceOrder } = await import("@/features/platform/support/erase-records");
    const gone = await db.transaction((tx) => eraseServiceOrder(tx, garageId, woId, userId));
    expect(gone.label).toBe("Job Card");
    expect(await db.select().from(schema.workOrder).where(eq(schema.workOrder.id, woId))).toHaveLength(0);
    expect(await db.select().from(schema.workOrderLine).where(eq(schema.workOrderLine.workOrderId, woId))).toHaveLength(0);
    const [after] = await db.select().from(schema.stockLevel).where(eq(schema.stockLevel.partId, oil));
    expect(toMilli(held!.reserved) - toMilli(after!.reserved)).toBe(4000);
  });

  it("keeps a typed service and an outside part, billed but not taken from stock", async () => {
    auth.rights = new Set(["job_sheets.create"]);
    const [before] = await db.select().from(schema.stockLevel).where(eq(schema.stockLevel.partId, oil));
    const r = await createServiceOrder({
      ...base(vehicleIds[1]!),
      allowSecondOpenJob: true,
      services: [{ custom: true, garageServiceId: "", description: "Underbody coating", minutes: "", unitPrice: "1500", taxRate: "1800" }],
      parts: [{ partId: "", description: "Wiper blade (customer brand)", quantity: "2", unitPrice: "350", taxRate: "1800" }],
      charges: [],
      discountValue: "",
    });
    if (!r.ok || "openJob" in r.data) throw new Error(JSON.stringify(r));
    const lines = await db.select().from(schema.workOrderLine).where(eq(schema.workOrderLine.workOrderId, r.data.id));
    const outside = lines.find((l) => l.description === "Wiper blade (customer brand)")!;
    expect(outside).toMatchObject({ kind: "part", partId: null, availability: null, unitPrice: 350_00 });
    expect(lines.find((l) => l.description === "Underbody coating")).toMatchObject({ kind: "service", garageServiceId: null });
    const [after] = await db.select().from(schema.stockLevel).where(eq(schema.stockLevel.partId, oil));
    expect(after!.reserved).toBe(before!.reserved);
  });
});
