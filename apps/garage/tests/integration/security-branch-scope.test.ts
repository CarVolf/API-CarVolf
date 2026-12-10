import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { eq } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "@bms-carvolf/database/schema";

/*
 * Branch scope on changes (finding F-05): someone who works only at Branch A can't lock, and so
 * can't change, a Branch B visit, job card or invoice of the same garage by sending its id.
 * Garage Admins and staff without assignments carry every branch in ctx.branches, so they still
 * can; system code passing a bare garage id is unaffected.
 */

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("branch scope on changes (integration)", () => {
  const pool = new Pool({ connectionString: url, max: 1 });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  const stamp = Date.now().toString().slice(-8);
  const ids = { garage: "", branchA: "", branchB: "", jobB: "", workOrderB: "", invoiceB: "" };

  const actor = (branches: string[]) => ({
    user: { id: `bs-${stamp}`, name: "Advisor", email: `bs-${stamp}@example.test` },
    garage: { id: ids.garage, name: "Branch Scope Garage", code: `BS${stamp}`, status: "active" as const },
    staff: { id: "00000000-0000-7000-8000-000000000001", name: "Advisor", roleKey: "advisor", roleName: "Service Advisor" },
    branches: branches.map((id) => ({ id, name: id === ids.branchA ? "Malviya Nagar" : "Tonk Road", code: "X", isPrimary: id === ids.branchA })),
  });

  beforeAll(async () => {
    const [g] = await db.insert(schema.garage).values({ code: `BS${stamp}`, name: "Branch Scope Garage", status: "active" }).returning();
    ids.garage = g!.id;
    const [a, b] = await db
      .insert(schema.branch)
      .values([
        { garageId: ids.garage, code: "MN", name: "Malviya Nagar", isPrimary: true },
        { garageId: ids.garage, code: "TR", name: "Tonk Road" },
      ])
      .returning();
    ids.branchA = a!.id;
    ids.branchB = b!.id;
    const [c] = await db.insert(schema.customer).values({ garageId: ids.garage, code: "CU-0001", name: "Ravi Sharma", phone: "+919829012345" }).returning();
    const [v] = await db.insert(schema.vehicle).values({ garageId: ids.garage, customerId: c!.id, make: "Maruti", model: "Swift VXi", registrationNo: `RJ 14 BS ${stamp.slice(-4)}`, registrationKey: `RJ14BS${stamp.slice(-4)}`, qrToken: `qr-bs-${stamp}` }).returning();
    const [j] = await db
      .insert(schema.job)
      .values({ garageId: ids.garage, branchId: ids.branchB, jobNumber: `BS${stamp}_0001`, customerId: c!.id, vehicleId: v!.id, stage: "in_service", odometerIn: 45_210 })
      .returning();
    ids.jobB = j!.id;
    const [wo] = await db.insert(schema.workOrder).values({ garageId: ids.garage, jobId: ids.jobB, number: `WO-BS-${stamp}`, status: "in_progress" }).returning();
    ids.workOrderB = wo!.id;
    const [inv] = await db
      .insert(schema.invoice)
      .values({ garageId: ids.garage, branchId: ids.branchB, customerId: c!.id, jobId: ids.jobB, customerName: "Ravi Sharma", taxableAmount: 900_00, subtotal: 900_00, total: 900_00 })
      .returning();
    ids.invoiceB = inv!.id;
  });

  afterAll(async () => {
    if (ids.garage) {
      await db.delete(schema.invoice).where(eq(schema.invoice.garageId, ids.garage));
      await db.delete(schema.job).where(eq(schema.job.garageId, ids.garage));
      await db.delete(schema.garage).where(eq(schema.garage.id, ids.garage));
    }
    await pool.end();
    await (globalThis as { pool?: Pool }).pool?.end();
  });

  it("refuses a Branch A person every Branch B record, and lets Branch B and whole-garage scopes through", async () => {
    const { lockJob } = await import("@bms-carvolf/core/features/jobs/service");
    const { lockWorkOrder } = await import("@bms-carvolf/core/features/job-sheets/service");
    const { lockInvoice } = await import("@bms-carvolf/core/features/invoices/billing");
    const { db: appDb } = await import("@bms-carvolf/core/server/db");
    const onlyA = actor([ids.branchA]);

    await expect(appDb.transaction((tx) => lockJob(tx, onlyA, ids.jobB))).rejects.toThrow(/no longer exists/);
    await expect(appDb.transaction((tx) => lockWorkOrder(tx, onlyA, ids.workOrderB))).rejects.toThrow(/no longer exists/);
    await expect(appDb.transaction((tx) => lockInvoice(tx, onlyA, ids.invoiceB))).rejects.toThrow(/no longer exists/);
    // No branches at all: nothing.
    await expect(appDb.transaction((tx) => lockJob(tx, actor([]), ids.jobB))).rejects.toThrow(/no longer exists/);

    for (const scope of [actor([ids.branchB]), actor([ids.branchA, ids.branchB]), ids.garage]) {
      await expect(appDb.transaction((tx) => lockJob(tx, scope, ids.jobB))).resolves.toMatchObject({ id: ids.jobB });
      await expect(appDb.transaction((tx) => lockWorkOrder(tx, scope, ids.workOrderB))).resolves.toMatchObject({ id: ids.workOrderB });
      await expect(appDb.transaction((tx) => lockInvoice(tx, scope, ids.invoiceB))).resolves.toMatchObject({ id: ids.invoiceB });
    }
  });

  it("stops a real change: a Branch A person can't return a Branch B visit without repair", async () => {
    const { db: appDb } = await import("@bms-carvolf/core/server/db");
    const jobs = await import("@bms-carvolf/core/features/jobs/service");
    const reason = schema.rwrCase.reason.enumValues[0];
    const stage = async () => (await db.select({ stage: schema.job.stage }).from(schema.job).where(eq(schema.job.id, ids.jobB)))[0]!.stage;
    const before = await stage();
    await expect(appDb.transaction((tx) => jobs.returnWithoutRepair(tx, actor([ids.branchA]), ids.jobB, { reason, note: "Customer declined the work" }))).rejects.toThrow(/no longer exists/);
    expect(await stage()).toBe(before);
    const [cases] = await db.select({ id: schema.rwrCase.id }).from(schema.rwrCase).where(eq(schema.rwrCase.jobId, ids.jobB));
    expect(cases).toBeUndefined();
  });
});
