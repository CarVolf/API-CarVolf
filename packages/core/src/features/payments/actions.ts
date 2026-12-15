"use server";

import { emailAfterResponse } from "../../server/email/later";
import { emailReceipt } from "../../server/email/customer";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "../../server/db";
import { invoice } from "@bms-carvolf/database/schema";
import { assertCan, ForbiddenError } from "../../server/auth/session";
import { fieldErrorsFrom, type ActionResult } from "../../lib/action";
import { InvoiceError } from "../invoices/service";
import { balanceOf, setPayLater } from "../invoices/billing";
import { allocateOldestFirst, parseRupees, recordPaymentSchema, type RecordPaymentInput } from "./schemas";
import { PaymentError, recordPayment } from "./service";

/**
 * Record Payment (Full / Partial) or Pay Later, from any screen. Payments need payments.create;
 * Pay Later needs payments.edit (advisors can collect but not let a car go unpaid).
 */
export async function recordPaymentAction(input: RecordPaymentInput): Promise<ActionResult<{ paymentId?: string; receiptNumber?: string }>> {
  const parsed = recordPaymentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error) };
  const v = parsed.data;
  try {
    if (v.mode === "pay_later") {
      const ctx = await assertCan("payments", "edit");
      if (v.invoiceIds.length !== 1) return { ok: false, message: "Pay Later applies to one invoice at a time." };
      await db.transaction((tx) => setPayLater(tx, ctx, v.invoiceIds[0]!, v.dueDate!));
      return { ok: true, data: {}, message: "Pay Later recorded. The balance stays in Outstanding." };
    }
    const ctx = await assertCan("payments", "create");
    const amount = parseRupees(v.amount)!;
    const r = await db.transaction(async (tx) => {
      const invoices = await tx
        .select({ id: invoice.id, number: invoice.number, total: invoice.total, amountPaid: invoice.amountPaid, dueDate: invoice.dueDate, payLater: invoice.payLater })
        .from(invoice)
        .where(and(eq(invoice.garageId, ctx.garage.id), inArray(invoice.id, v.invoiceIds)));
      const due = invoices.reduce((s, i) => s + balanceOf(i), 0);
      if (amount > due) throw new PaymentError(`Only ₹${(due / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 })} is due on ${invoices.length === 1 ? "this invoice" : "these invoices"}.`);
      if (v.mode === "full" && amount !== due) throw new PaymentError("A full payment must clear the balance. Choose Partial for less.");
      const allocations = allocateOldestFirst(
        invoices.map((i) => ({ ...i, number: i.number ?? "" })),
        amount,
      );
      return recordPayment(tx, ctx, {
        customerId: v.customerId,
        method: v.method,
        amount,
        reference: v.reference,
        // A date-only entry: received at noon India time on that day (today → now).
        receivedAt: v.receivedOn === new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date()) ? new Date() : new Date(`${v.receivedOn}T12:00:00+05:30`),
        note: v.note,
        allocations,
      });
    });
    emailAfterResponse(() => emailReceipt(ctx.garage.id, r.id));
    return { ok: true, data: { paymentId: r.id, receiptNumber: r.receiptNumber }, message: `Payment recorded. Receipt ${r.receiptNumber}.` };
  } catch (err) {
    if (err instanceof ForbiddenError || err instanceof PaymentError || err instanceof InvoiceError) return { ok: false, message: err.message };
    throw err;
  }
}
