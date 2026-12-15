import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { eq } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "@bms-carvolf/database/schema";
import { InvoiceError } from "@bms-carvolf/core/features/invoices/service";
import { isSettled, issueInvoice, setPayLater, todayIST, voidInvoice } from "@bms-carvolf/core/features/invoices/billing";
import { PaymentError, recordPayment } from "@bms-carvolf/core/features/payments/service";
import { allocateOldestFirst, parseRupees } from "@bms-carvolf/core/features/payments/schemas";
import { financialYear } from "@bms-carvolf/core/lib/numbering";
import type { ServiceActor } from "@bms-carvolf/core/features/jobs/service";

const url = process.env.TEST_DATABASE_URL;

describe("payment helpers", () => {
  it("parses rupee amounts to paise", () => {
    expect(parseRupees("2,536")).toBe(253600);
    expect(parseRupees("₹ 99.5")).toBe(9950);
    expect(parseRupees("1.234")).toBeUndefined();
    expect(parseRupees("-5")).toBeUndefined();
  });
  it("spreads a payment oldest-due first", () => {
    const inv = [
      { id: "b", number: "INV/2", total: 1000, amountPaid: 0, dueDate: "2026-12-01", payLater: false },
      { id: "a", number: "INV/1", total: 500, amountPaid: 100, dueDate: "2026-11-01", payLater: false },
    ];
    expect(allocateOldestFirst(inv, 700)).toEqual([
      { invoiceId: "a", amount: 400 },
      { invoiceId: "b", amount: 300 },
    ]);
  });
});

describe.skipIf(!url)("billing core (integration)", () => {
  const pool = new Pool({ connectionString: url, max: 1 });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  const stamp = Date.now().toString().slice(-8);
  const userId = `bill-test-${stamp}`;
  let garageId = "";
  let branchId = "";
  let customerId = "";
  let jobId = "";
  let ctx: ServiceActor;

  async function draft(total: number, opts: { jobId?: string | null } = {}) {
    const [inv] = await db
      .insert(schema.invoice)
      .values({ garageId, branchId, customerId, jobId: opts.jobId ?? null, customerName: "Ravi Sharma", taxableAmount: total, subtotal: total, total })
      .returning();
    await db.insert(schema.invoiceLine).values({ invoiceId: inv!.id, kind: "labour", description: "Labour", unitPrice: total, taxableAmount: total, total });
    return inv!.id;
  }
  const get = async (id: string) => (await db.select().from(schema.invoice).where(eq(schema.invoice.id, id)))[0]!;

  beforeAll(async () => {
    await db.insert(schema.user).values({ id: userId, name: "Accountant", email: `${userId}@example.test` });
    const [g] = await db.insert(schema.garage).values({ code: `BLT${stamp}`, name: "Billing Test Garage" }).returning();
    garageId = g!.id;
    const [b] = await db.insert(schema.branch).values({ garageId, code: "T1", name: "Test Branch" }).returning();
    branchId = b!.id;
    const [c] = await db.insert(schema.customer).values({ garageId, code: "CU-0001", name: "Ravi Sharma", phone: "+919829012345" }).returning();
    customerId = c!.id;
    const [v] = await db
      .insert(schema.vehicle)
      .values({ garageId, customerId, make: "Tata", model: "Nexon", registrationNo: "RJ-14-CB-7781", registrationKey: "RJ14CB7781", qrToken: `qrb-${stamp}` })
      .returning();
    const [j] = await db.insert(schema.job).values({ garageId, branchId, jobNumber: `BLT${stamp}_0001`, customerId, vehicleId: v!.id, stage: "in_service" }).returning();
    jobId = j!.id;
    ctx = {
      user: { id: userId, name: "Accountant", email: `${userId}@example.test` },
      garage: { id: garageId, name: g!.name, code: g!.code, status: "active" },
      staff: { id: "00000000-0000-7000-8000-000000000000", name: "Accountant", roleKey: "accountant", roleName: "Accountant" },
    };
  });

  afterAll(async () => {
    if (garageId) {
      await db.delete(schema.payment).where(eq(schema.payment.garageId, garageId));
      await db.delete(schema.invoice).where(eq(schema.invoice.garageId, garageId));
      await db.delete(schema.job).where(eq(schema.job.garageId, garageId));
      await db.delete(schema.garage).where(eq(schema.garage.id, garageId));
    }
    await db.delete(schema.user).where(eq(schema.user.id, userId));
    await pool.end();
  });

  it("issues a job invoice only after QC pass, with the FY series number", async () => {
    const id = await draft(2536_00, { jobId });
    await expect(db.transaction((tx) => issueInvoice(tx, ctx, id))).rejects.toThrow(InvoiceError);
    await db.update(schema.job).set({ stage: "ready_for_delivery" }).where(eq(schema.job.id, jobId));
    const { number } = await db.transaction((tx) => issueInvoice(tx, ctx, id));
    expect(number).toMatch(/^(INV|RCT)-0001$/);
    const inv = await get(id);
    expect(inv).toMatchObject({ status: "issued", dueDate: todayIST(), financialYear: financialYear(new Date()) });
    await expect(db.transaction((tx) => issueInvoice(tx, ctx, id))).rejects.toThrow(InvoiceError);
    expect(isSettled(inv)).toBe(false);
  });

  it("records partial then full payments and blocks overpayment", async () => {
    const [inv] = await db.select().from(schema.invoice).where(eq(schema.invoice.jobId, jobId));
    const pay = (amount: number) =>
      db.transaction((tx) => recordPayment(tx, ctx, { customerId, method: "upi", amount, allocations: [{ invoiceId: inv!.id, amount }] }));
    const first = await pay(1000_00);
    expect(first.receiptNumber).toMatch(/^(INV|RCT)-0001$/);
    expect(await get(inv!.id)).toMatchObject({ amountPaid: 1000_00, paymentStatus: "partial" });
    await expect(pay(2000_00)).rejects.toThrow(PaymentError);
    await expect(
      db.transaction((tx) => recordPayment(tx, ctx, { customerId, method: "cheque", amount: 100, allocations: [{ invoiceId: inv!.id, amount: 100 }] })),
    ).rejects.toThrow(/cheque number/);
    await pay(1536_00);
    const paid = await get(inv!.id);
    expect(paid).toMatchObject({ amountPaid: 2536_00, paymentStatus: "paid" });
    expect(isSettled(paid)).toBe(true);
    await expect(db.transaction((tx) => voidInvoice(tx, ctx, inv!.id, "Wrong customer"))).rejects.toThrow(InvoiceError);
  });

  it("voiding a job invoice cancels an issued gate pass", async () => {
    const [j] = await db.select().from(schema.job).where(eq(schema.job.id, jobId));
    const [j2] = await db
      .insert(schema.job)
      .values({ garageId, branchId, jobNumber: `BLT${stamp}_0002`, customerId, vehicleId: j!.vehicleId, stage: "ready_for_delivery" })
      .returning();
    const id = await draft(800_00, { jobId: j2!.id });
    await db.transaction((tx) => issueInvoice(tx, ctx, id));
    await db.transaction((tx) => setPayLater(tx, ctx, id, todayIST()));
    const [d] = await db.insert(schema.delivery).values({ garageId, jobId: j2!.id, status: "gate_pass_issued" }).returning();
    const [gp] = await db
      .insert(schema.gatePass)
      .values({ garageId, deliveryId: d!.id, number: `GP-T-${stamp}`, receiverName: "Ravi", receiverPhone: "+919829012345", idProofType: "driving_licence", scanToken: `tok-${stamp}`, otpHash: "x", otpExpiresAt: new Date(Date.now() + 60_000) })
      .returning();
    await db.transaction((tx) => voidInvoice(tx, ctx, id, "Wrong rate"));
    const [after] = await db.select().from(schema.gatePass).where(eq(schema.gatePass.id, gp!.id));
    expect(after!.revokedAt).not.toBeNull();
    const [dAfter] = await db.select().from(schema.delivery).where(eq(schema.delivery.id, d!.id));
    expect(dAfter!.status).toBe("ready");
  });

  it("allows Pay Later with a due date, and voids an unpaid invoice keeping its number", async () => {
    const id = await draft(500_00);
    await expect(db.transaction((tx) => setPayLater(tx, ctx, id, todayIST()))).rejects.toThrow(InvoiceError);
    const { number } = await db.transaction((tx) => issueInvoice(tx, ctx, id));
    await db.transaction((tx) => setPayLater(tx, ctx, id, todayIST()));
    expect(isSettled(await get(id))).toBe(true);
    await db.transaction((tx) => voidInvoice(tx, ctx, id, "Billed twice"));
    expect(await get(id)).toMatchObject({ status: "void", number, payLater: false, voidReason: "Billed twice" });
    await expect(
      db.transaction((tx) => recordPayment(tx, ctx, { customerId, method: "cash", amount: 100, allocations: [{ invoiceId: id, amount: 100 }] })),
    ).rejects.toThrow(/void/);
  });
});
