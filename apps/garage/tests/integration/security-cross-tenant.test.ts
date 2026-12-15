import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { and, count, eq } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "@bms-carvolf/database/schema";
import type { ServiceActor } from "@bms-carvolf/core/features/jobs/service";
import type { GatePassInput } from "@bms-carvolf/core/features/delivery/schemas";

/*
 * Tenant isolation: garage B's context handed garage A's ids must behave as "not found" and
 * change nothing, for a representative set of service functions and server actions.
 */

const url = process.env.TEST_DATABASE_URL;

// Server actions call assertCan; here it always returns garage B's context with every right.
const auth = vi.hoisted(() => ({ ctx: null as unknown }));
vi.mock("@bms-carvolf/core/server/auth/session", () => {
  class ForbiddenError extends Error {}
  return { ForbiddenError, assertCan: async () => auth.ctx, assertGarage: async () => auth.ctx };
});
vi.mock("next/cache", () => ({ updateTag: () => {}, revalidateTag: () => {}, revalidatePath: () => {}, cacheTag: () => {}, cacheLife: () => {} }));

describe.skipIf(!url)("cross-tenant isolation (integration)", () => {
  const pool = new Pool({ connectionString: url, max: 1 });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  const stamp = Date.now().toString().slice(-8);
  const userA = `xt-a-${stamp}`;
  const userB = `xt-b-${stamp}`;
  const garages: string[] = [];

  let ctxA: ServiceActor;
  let ctxB: ServiceActor & { branch: { id: string; name: string; code: string } };
  const a = { garage: "", branch: "", customer: "", vehicle: "", spareVehicle: "", estimate: "", draftInvoice: "", issuedInvoice: "", gatePass: "", otp: "", deliveryJob: "" };
  let branchB = "";
  let customerB = "";

  let jobs: typeof import("@bms-carvolf/core/features/jobs/service");
  let estimates: typeof import("@bms-carvolf/core/features/estimates/service");
  let billing: typeof import("@bms-carvolf/core/features/invoices/billing");
  let payments: typeof import("@bms-carvolf/core/features/payments/service");
  let delivery: typeof import("@bms-carvolf/core/features/delivery/service");
  let customerActions: typeof import("@bms-carvolf/core/features/customers/actions");
  let vehicleActions: typeof import("@bms-carvolf/core/features/vehicles/actions");
  let deliveryActions: typeof import("@bms-carvolf/core/features/delivery/actions");

  const pass: GatePassInput = {
    receiverName: "Ravi Sharma",
    receiverPhone: "+919829012345",
    relation: "owner",
    idProofType: "driving_licence",
    idProofLast4: "4821",
    odometerOut: 45_230,
  };

  async function makeGarage(code: string, name: string, userId: string) {
    const [g] = await db.insert(schema.garage).values({ code, name }).returning();
    garages.push(g!.id);
    const [b] = await db.insert(schema.branch).values({ garageId: g!.id, code: "T1", name: "Main Branch" }).returning();
    const [c] = await db.insert(schema.customer).values({ garageId: g!.id, code: "CU-0001", name: "Ravi Sharma", phone: "+919829012345" }).returning();
    const [s] = await db.insert(schema.staff).values({ garageId: g!.id, userId, employeeCode: "EMP-0001", name: "Service Advisor" }).returning();
    const actor: ServiceActor = {
      user: { id: userId, name: "Service Advisor", email: `${userId}@example.test` },
      garage: { id: g!.id, name, code, status: "active" },
      staff: { id: s!.id, name: "Service Advisor", roleKey: "garage_admin", roleName: "Garage Admin" },
    };
    return { garageId: g!.id, branchId: b!.id, customerId: c!.id, actor };
  }

  const snapshot = async () => {
    const [est] = await db.select().from(schema.estimate).where(eq(schema.estimate.id, a.estimate));
    const [draft] = await db.select().from(schema.invoice).where(eq(schema.invoice.id, a.draftInvoice));
    const [issued] = await db.select().from(schema.invoice).where(eq(schema.invoice.id, a.issuedInvoice));
    const [gp] = await db.select().from(schema.gatePass).where(eq(schema.gatePass.id, a.gatePass));
    const [cust] = await db.select().from(schema.customer).where(eq(schema.customer.id, a.customer));
    const [veh] = await db.select().from(schema.vehicle).where(eq(schema.vehicle.id, a.spareVehicle));
    const [jobsOfSpare] = await db.select({ n: count() }).from(schema.job).where(eq(schema.job.vehicleId, a.spareVehicle));
    const [bPayments] = await db.select({ n: count() }).from(schema.payment).where(eq(schema.payment.garageId, ctxB.garage.id));
    const [bLog] = await db.select({ n: count() }).from(schema.activityLog).where(eq(schema.activityLog.garageId, ctxB.garage.id));
    return {
      estimate: { status: est!.status, decidedAt: est!.decidedAt },
      draft: { status: draft!.status, number: draft!.number },
      issued: { amountPaid: issued!.amountPaid, status: issued!.status, payLater: issued!.payLater },
      gatePass: { verifiedAt: gp!.verifiedAt, otpAttempts: gp!.otpAttempts },
      customer: { deletedAt: cust!.deletedAt },
      vehicle: { deletedAt: veh!.deletedAt, status: veh!.status },
      jobsOfSpare: jobsOfSpare!.n,
      bPayments: bPayments!.n,
      bLog: bLog!.n,
    };
  };

  beforeAll(async () => {
    jobs = await import("@bms-carvolf/core/features/jobs/service");
    estimates = await import("@bms-carvolf/core/features/estimates/service");
    billing = await import("@bms-carvolf/core/features/invoices/billing");
    payments = await import("@bms-carvolf/core/features/payments/service");
    delivery = await import("@bms-carvolf/core/features/delivery/service");
    customerActions = await import("@bms-carvolf/core/features/customers/actions");
    vehicleActions = await import("@bms-carvolf/core/features/vehicles/actions");
    deliveryActions = await import("@bms-carvolf/core/features/delivery/actions");

    await db.insert(schema.user).values([
      { id: userA, name: "Advisor A", email: `${userA}@example.test` },
      { id: userB, name: "Advisor B", email: `${userB}@example.test` },
    ]);
    const A = await makeGarage(`XTA${stamp}`, "Garage A", userA);
    const B = await makeGarage(`XTB${stamp}`, "Garage B", userB);
    ctxA = A.actor;
    a.garage = A.garageId;
    a.branch = A.branchId;
    a.customer = A.customerId;
    branchB = B.branchId;
    customerB = B.customerId;
    ctxB = { ...B.actor, branch: { id: B.branchId, name: "Main Branch", code: "T1" } };
    auth.ctx = { ...ctxB, access: { modules: [], permissions: {} }, branches: [], memberships: [], platform: null };

    const vehicle = async (reg: string) =>
      (
        await db
          .insert(schema.vehicle)
          .values({ garageId: a.garage, customerId: a.customer, make: "Maruti", model: "Swift VXi", registrationNo: reg, registrationKey: reg.replace(/\W/g, ""), qrToken: `qr-xt-${stamp}-${reg}` })
          .returning()
      )[0]!.id;
    a.vehicle = await vehicle("MH-12-AB-3456");
    a.spareVehicle = await vehicle("MH-12-AB-3457");

    // Garage A: a job with a sent estimate.
    const checked = await db.transaction((tx) =>
      jobs.checkInVehicle(tx, ctxA, { branchId: a.branch, customerId: a.customer, vehicleId: a.vehicle, source: "walk_in", complaint: "Brake noise", odometerIn: 42_100 }),
    );
    const est = await db.transaction((tx) =>
      estimates.createEstimate(
        tx,
        ctxA,
        checked.id,
        {
          lines: [{ kind: "labour", garageServiceId: null, partId: null, description: "Brake service labour", quantity: "1", unitPrice: 600_00, taxRate: 1800, minutes: 60 }],
          discountMode: "amount",
          discountValue: "",
          withGst: true,
          notes: null,
        },
        true,
      ),
    );
    a.estimate = est.id;

    // Garage A: a delivery-ready job with an issued, paid invoice and a live gate pass, plus a draft invoice.
    const [v3] = await db
      .insert(schema.vehicle)
      .values({ garageId: a.garage, customerId: a.customer, make: "Hyundai", model: "Creta SX", registrationNo: "RJ-14-CB-7781", registrationKey: "RJ14CB7781", qrToken: `qr-xt-${stamp}-d` })
      .returning();
    const [j] = await db
      .insert(schema.job)
      .values({ garageId: a.garage, branchId: a.branch, jobNumber: `XT${stamp}_0001`, customerId: a.customer, vehicleId: v3!.id, stage: "ready_for_delivery", odometerIn: 45_210 })
      .returning();
    a.deliveryJob = j!.id;
    await db.insert(schema.workOrder).values({ garageId: a.garage, jobId: j!.id, number: `WO-XT-${stamp}`, status: "completed", isLocked: true });
    const invoiceRow = async () =>
      (
        await db
          .insert(schema.invoice)
          .values({ garageId: a.garage, branchId: a.branch, customerId: a.customer, jobId: j!.id, customerName: "Ravi Sharma", taxableAmount: 2500_00, subtotal: 2500_00, total: 2500_00 })
          .returning()
      )[0]!.id;
    a.issuedInvoice = await invoiceRow();
    await db.insert(schema.invoiceLine).values({ invoiceId: a.issuedInvoice, kind: "labour", description: "General service labour", unitPrice: 2500_00, taxableAmount: 2500_00, total: 2500_00 });
    await db.transaction((tx) => billing.issueInvoice(tx, ctxA, a.issuedInvoice));
    await db.transaction((tx) => payments.recordPayment(tx, ctxA, { customerId: a.customer, method: "upi", amount: 2500_00, allocations: [{ invoiceId: a.issuedInvoice, amount: 2500_00 }] }));
    const { MANUAL_CHECK_KEYS } = await import("@bms-carvolf/core/features/delivery/schemas");
    for (const k of MANUAL_CHECK_KEYS) await db.transaction((tx) => delivery.setChecklistItem(tx, ctxA, j!.id, k, true));
    const gp = await db.transaction((tx) => delivery.issueGatePass(tx, ctxA, j!.id, pass));
    a.gatePass = gp.id;
    a.otp = gp.otp;
    // A second, unissued invoice on another job of garage A.
    const [j2] = await db
      .insert(schema.job)
      .values({ garageId: a.garage, branchId: a.branch, jobNumber: `XT${stamp}_0002`, customerId: a.customer, vehicleId: a.spareVehicle, stage: "delivered", odometerIn: 1000 })
      .returning();
    const [d2] = await db
      .insert(schema.invoice)
      .values({ garageId: a.garage, branchId: a.branch, customerId: a.customer, jobId: j2!.id, customerName: "Ravi Sharma", taxableAmount: 900_00, subtotal: 900_00, total: 900_00 })
      .returning();
    await db.insert(schema.invoiceLine).values({ invoiceId: d2!.id, kind: "labour", description: "Wash", unitPrice: 900_00, taxableAmount: 900_00, total: 900_00 });
    a.draftInvoice = d2!.id;
  });

  afterAll(async () => {
    for (const g of garages) {
      await db.delete(schema.payment).where(eq(schema.payment.garageId, g));
      await db.delete(schema.invoice).where(eq(schema.invoice.garageId, g));
      await db.delete(schema.job).where(eq(schema.job.garageId, g));
      await db.delete(schema.garage).where(eq(schema.garage.id, g));
    }
    await db.delete(schema.rateLimit).where(eq(schema.rateLimit.key, `app:gate-verify:user:${userB}`));
    await db.delete(schema.rateLimit).where(eq(schema.rateLimit.key, `app:gate-verify:pass:${a.gatePass}`));
    await db.delete(schema.user).where(eq(schema.user.id, userA));
    await db.delete(schema.user).where(eq(schema.user.id, userB));
    await pool.end();
  });

  it("refuses garage A's records in garage B's services and leaves them untouched", async () => {
    const before = await snapshot();

    await expect(
      db.transaction((tx) => jobs.checkInVehicle(tx, ctxB, { branchId: branchB, customerId: customerB, vehicleId: a.spareVehicle, source: "walk_in", complaint: "Noise", odometerIn: 1 })),
    ).rejects.toThrow(/not found|no longer|isn't|doesn't/i);
    await expect(
      db.transaction((tx) => jobs.checkInVehicle(tx, ctxB, { branchId: a.branch, customerId: a.customer, vehicleId: a.spareVehicle, source: "walk_in", complaint: "Noise", odometerIn: 1 })),
    ).rejects.toThrow();
    await expect(db.transaction((tx) => estimates.approveEstimate(tx, ctxB, a.estimate))).rejects.toThrow(/not found|no longer/i);
    await expect(db.transaction((tx) => estimates.rejectEstimate(tx, ctxB, a.estimate, { reason: "cost_too_high" }))).rejects.toThrow(/not found|no longer/i);
    await expect(db.transaction((tx) => billing.issueInvoice(tx, ctxB, a.draftInvoice))).rejects.toThrow(/not found|no longer/i);
    await expect(db.transaction((tx) => billing.voidInvoice(tx, ctxB, a.issuedInvoice, "Entered twice"))).rejects.toThrow(/not found|no longer/i);
    await expect(
      db.transaction((tx) => payments.recordPayment(tx, ctxB, { customerId: a.customer, method: "cash", amount: 100_00, allocations: [{ invoiceId: a.issuedInvoice, amount: 100_00 }] })),
    ).rejects.toThrow();
    await expect(
      db.transaction((tx) => payments.recordPayment(tx, ctxB, { customerId: customerB, method: "cash", amount: 100_00, allocations: [{ invoiceId: a.issuedInvoice, amount: 100_00 }] })),
    ).rejects.toThrow();
    const gate = await db.transaction((tx) => delivery.verifyAtGate(tx, ctxB, { gatePassId: a.gatePass, otp: a.otp }));
    expect(gate).toMatchObject({ released: false, reason: "not_found" });
    await expect(db.transaction((tx) => delivery.setChecklistItem(tx, ctxB, a.deliveryJob, "washed", false))).rejects.toThrow(/not found|no longer/i);

    expect(await snapshot()).toEqual(before);
  });

  it("refuses a purchase order for a branch the person doesn't work at", async () => {
    const saved = auth.ctx;
    auth.ctx = { ...ctxB, access: { modules: ["inventory"], permissions: { inventory: ["view", "create", "edit"] } }, branches: [{ ...ctxB.branch, isPrimary: true }], memberships: [], platform: null };
    try {
      const poActions = await import("@bms-carvolf/core/features/inventory/purchase-orders/actions");
      const draft = (branchId: string) => ({
        intent: "draft" as const,
        supplierId: crypto.randomUUID(),
        branchId,
        lines: [{ partId: crypto.randomUUID(), quantity: "1", unitCost: "100", taxRate: "18" }],
      });
      const count = async () => (await db.select({ n: schema.purchaseOrder.id }).from(schema.purchaseOrder)).length;
      const before = await count();
      // Garage A's branch, and any branch id not among this person's branches.
      for (const other of [a.branch, crypto.randomUUID()]) {
        expect(await poActions.savePurchaseOrder(null, draft(other) as never)).toMatchObject({ ok: false, fieldErrors: { branchId: [expect.stringMatching(/your branches/)] } });
      }
      // Their own branch passes this check (and stops later, at the made-up supplier).
      const own = await poActions.savePurchaseOrder(null, draft(ctxB.branch.id) as never);
      expect(own.ok).toBe(false);
      expect(own).not.toMatchObject({ fieldErrors: { branchId: expect.anything() } });
      expect(await count()).toBe(before);
    } finally {
      auth.ctx = saved;
    }
  });

  it("refuses garage A's records in garage B's server actions", async () => {
    const before = await snapshot();
    expect(await customerActions.archiveCustomer(a.customer)).toMatchObject({ ok: false });
    expect(await vehicleActions.archiveVehicle(a.spareVehicle)).toMatchObject({ ok: false });
    expect(await vehicleActions.setVehicleStatus(a.spareVehicle, "inactive")).toMatchObject({ ok: false });
    const otp = await deliveryActions.verifyOtpAction(a.gatePass, { otp: a.otp });
    expect(otp).toMatchObject({ ok: true, data: { released: false, reason: "not_found" } });
    expect(await snapshot()).toEqual(before);
    // The real pass still works for garage A.
    const ok = await db.transaction((tx) => delivery.verifyAtGate(tx, ctxA, { gatePassId: a.gatePass, otp: a.otp }));
    expect(ok).toMatchObject({ released: true });
    const [gp] = await db.select({ verifiedAt: schema.gatePass.verifiedAt }).from(schema.gatePass).where(and(eq(schema.gatePass.id, a.gatePass), eq(schema.gatePass.garageId, a.garage)));
    expect(gp!.verifiedAt).not.toBeNull();
  });
});
