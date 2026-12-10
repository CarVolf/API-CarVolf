import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { eq } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "@bms-carvolf/database/schema";
import { issueInvoice, todayIST } from "@bms-carvolf/core/features/invoices/billing";
import { PaymentError, recordPayment } from "@bms-carvolf/core/features/payments/service";
import { allocateOldestFirst } from "@bms-carvolf/core/features/payments/schemas";
import { outstandingForExport } from "@bms-carvolf/core/features/payments/queries";
import type { ServiceActor } from "@bms-carvolf/core/features/jobs/service";

const url = process.env.TEST_DATABASE_URL;

/** today − n days as YYYY-MM-DD (calendar maths in UTC on IST dates). */
function daysAgo(today: string, n: number) {
  return new Date(Date.parse(`${today}T00:00:00Z`) - n * 864e5).toISOString().slice(0, 10);
}

describe.skipIf(!url)("payments and outstanding (integration)", () => {
  const pool = new Pool({ connectionString: url, max: 2 });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  const stamp = Date.now().toString().slice(-8);
  const userId = `pay-test-${stamp}`;
  let garageId = "";
  let branchId = "";
  let customerId = "";
  let otherCustomerId = "";
  let ctx: ServiceActor;

  async function issued(total: number, opts: { customer?: string; dueDaysAgo?: number } = {}) {
    const [inv] = await db
      .insert(schema.invoice)
      .values({ garageId, branchId, customerId: opts.customer ?? customerId, customerName: "Ravi Sharma", taxableAmount: total, subtotal: total, total })
      .returning();
    await db.insert(schema.invoiceLine).values({ invoiceId: inv!.id, kind: "labour", description: "Labour", unitPrice: total, taxableAmount: total, total });
    const { number } = await db.transaction((tx) => issueInvoice(tx, ctx, inv!.id));
    // Back-date the due date to build an ageing spread (issueInvoice won't accept past dates).
    if (opts.dueDaysAgo) await db.update(schema.invoice).set({ dueDate: daysAgo(todayIST(), opts.dueDaysAgo) }).where(eq(schema.invoice.id, inv!.id));
    const [row] = await db.select().from(schema.invoice).where(eq(schema.invoice.id, inv!.id));
    return { ...row!, number };
  }

  beforeAll(async () => {
    await db.insert(schema.user).values({ id: userId, name: "Accountant", email: `${userId}@example.test` });
    const [g] = await db.insert(schema.garage).values({ code: `PAY${stamp}`, name: "Payments Test Garage" }).returning();
    garageId = g!.id;
    const [b] = await db.insert(schema.branch).values({ garageId, code: "T1", name: "Test Branch" }).returning();
    branchId = b!.id;
    const [c] = await db.insert(schema.customer).values({ garageId, code: "CU-0001", name: "Ravi Sharma", phone: "+919829012345" }).returning();
    customerId = c!.id;
    const [c2] = await db.insert(schema.customer).values({ garageId, code: "CU-0002", name: "Priya Mehta", phone: "+919829054321" }).returning();
    otherCustomerId = c2!.id;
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
      await db.delete(schema.garage).where(eq(schema.garage.id, garageId));
    }
    await db.delete(schema.user).where(eq(schema.user.id, userId));
    await pool.end();
  });

  it("allocates one payment across several invoices, oldest due first", async () => {
    const older = await issued(1000_00, { dueDaysAgo: 40 });
    const newer = await issued(2000_00);
    const amount = 1500_00;
    const allocations = allocateOldestFirst(
      [newer, older].map((i) => ({ id: i.id, number: i.number, total: i.total, amountPaid: i.amountPaid, dueDate: i.dueDate, payLater: i.payLater })),
      amount,
    );
    expect(allocations).toEqual([
      { invoiceId: older.id, amount: 1000_00 },
      { invoiceId: newer.id, amount: 500_00 },
    ]);
    const r = await db.transaction((tx) => recordPayment(tx, ctx, { customerId, method: "bank_transfer", reference: "UTR8812345", amount, allocations }));
    expect(r.receiptNumber).toMatch(/^(INV|RCT)-0001$/);
    const [a, b] = await Promise.all([older, newer].map(async (i) => (await db.select().from(schema.invoice).where(eq(schema.invoice.id, i.id)))[0]!));
    expect(a).toMatchObject({ amountPaid: 1000_00, paymentStatus: "paid" });
    expect(b).toMatchObject({ amountPaid: 500_00, paymentStatus: "partial" });
    const allocs = await db.select().from(schema.paymentAllocation).where(eq(schema.paymentAllocation.paymentId, r.id));
    expect(allocs.map((x) => x.amount).sort((x, y) => x - y)).toEqual([500_00, 1000_00]);
  });

  it("rejects allocations that don't add up or belong to another customer", async () => {
    const mine = await issued(300_00);
    const theirs = await issued(300_00, { customer: otherCustomerId });
    await expect(
      db.transaction((tx) => recordPayment(tx, ctx, { customerId, method: "cash", amount: 300_00, allocations: [{ invoiceId: mine.id, amount: 200_00 }] })),
    ).rejects.toThrow(PaymentError);
    await expect(
      db.transaction((tx) =>
        recordPayment(tx, ctx, {
          customerId,
          method: "cash",
          amount: 400_00,
          allocations: [
            { invoiceId: mine.id, amount: 100_00 },
            { invoiceId: theirs.id, amount: 300_00 },
          ],
        }),
      ),
    ).rejects.toThrow(/another customer/);
  });

  it("buckets outstanding invoices by days past the due date", async () => {
    await issued(110_00, { dueDaysAgo: 75 });
    await issued(120_00, { dueDaysAgo: 120 });
    const rows = await outstandingForExport(garageId, branchId);
    const byAmount = new Map(rows.map((r) => [r.due, r]));
    expect(byAmount.get(1500_00)).toMatchObject({ daysOverdue: 0, bucket: "0-30" }); // the partly paid, not yet due
    expect(byAmount.get(110_00)).toMatchObject({ daysOverdue: 75, bucket: "61-90" });
    expect(byAmount.get(120_00)).toMatchObject({ daysOverdue: 120, bucket: "90+" });
    // Paid invoices drop out; oldest due date first.
    expect(rows.some((r) => r.due === 0)).toBe(false);
    expect(rows[0]!.daysOverdue).toBe(120);
    // Other branches' and garages' invoices never appear.
    expect(await outstandingForExport(garageId, "00000000-0000-7000-8000-000000000001")).toEqual([]);
  });
});
