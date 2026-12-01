import { z } from "zod";

/** Client-safe payment constants and the Record Payment form schema (shared with the server action). */

export const PAYMENT_METHOD_OPTIONS = [
  { value: "cash", label: "Cash" },
  { value: "upi", label: "UPI" },
  { value: "card", label: "Card" },
  { value: "bank_transfer", label: "Bank Transfer" },
  { value: "cheque", label: "Cheque" },
  { value: "net_banking", label: "Net Banking" },
  { value: "wallet", label: "Wallet" },
] as const;
export type PaymentMethodKey = (typeof PAYMENT_METHOD_OPTIONS)[number]["value"];
const METHOD_KEYS = PAYMENT_METHOD_OPTIONS.map((o) => o.value) as [PaymentMethodKey, ...PaymentMethodKey[]];
/** Methods whose payments must carry a reference (cheque no., card digits, bank reference). */
export const NEEDS_REFERENCE: readonly string[] = ["cheque", "card", "bank_transfer", "net_banking"];

/** How Record Payment's reference field reads for a method; `referenceError` holds the matching rule. */
export function referenceField(method: string | undefined): { label: string; required: boolean; help: string } {
  if (method === "cheque") return { label: "Cheque No.", required: true, help: "The number printed on the cheque." };
  if (method === "card") return { label: "Card No. (last 6 digits)", required: true, help: "The last 6 digits on the card or the charge slip." };
  if (method === "bank_transfer") return { label: "Reference No.", required: true, help: "The bank transfer's reference (UTR)." };
  if (method === "net_banking") return { label: "Reference", required: true, help: "Bank transaction reference (UTR)." };
  return { label: "Reference", required: false, help: "UPI reference, if any." };
}

/** Why a payment's reference won't do for its method, or null. Used by the form and the server. */
export function referenceError(method: string, reference: string | null | undefined): string | null {
  const ref = reference?.trim() ?? "";
  if (method === "card") return /^\d{6}$/.test(ref) ? null : "Enter the last 6 digits of the card.";
  if (!NEEDS_REFERENCE.includes(method) || ref) return null;
  if (method === "cheque") return "Enter the cheque number.";
  if (method === "bank_transfer") return "Enter the reference number.";
  return "Enter the transaction reference (UTR).";
}

/** "1,234.50" → 123450 paise; undefined when not a valid positive amount with ≤ 2 decimals. */
export function parseRupees(value: string): number | undefined {
  const v = value.replace(/[₹,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(v)) return undefined;
  const [r, p = ""] = v.split(".");
  return Number(r) * 100 + Number(p.padEnd(2, "0"));
}

export function paiseToRupeesInput(paise: number): string {
  return paise % 100 === 0 ? String(paise / 100) : (paise / 100).toFixed(2);
}

export const recordPaymentSchema = z
  .object({
    customerId: z.uuid(),
    mode: z.enum(["full", "partial", "pay_later"]),
    method: z.enum(METHOD_KEYS, { error: "Choose how the customer paid." }),
    amount: z.string().trim(),
    reference: z.string().trim().max(60, "Keep the reference under 60 characters.").optional(),
    receivedOn: z.iso.date("Choose the payment date."),
    note: z.string().trim().max(300, "Keep the note under 300 characters.").optional(),
    invoiceIds: z.array(z.uuid()).min(1, "Choose at least one invoice."),
    dueDate: z.string().optional(),
  })
  .superRefine((v, ctx) => {
    if (v.mode === "pay_later") {
      if (!v.dueDate || !/^\d{4}-\d{2}-\d{2}$/.test(v.dueDate)) ctx.addIssue({ code: "custom", path: ["dueDate"], message: "Choose when the balance is due." });
      return;
    }
    const paise = parseRupees(v.amount);
    if (!paise || paise <= 0) ctx.addIssue({ code: "custom", path: ["amount"], message: "Enter an amount, e.g. 2500 or 2500.50." });
    const referenceIssue = referenceError(v.method, v.reference);
    if (referenceIssue) ctx.addIssue({ code: "custom", path: ["reference"], message: referenceIssue });
  });
export type RecordPaymentInput = z.input<typeof recordPaymentSchema>;

/** An invoice the dialog can settle. Amounts in paise. */
export type PayableInvoice = { id: string; number: string; total: number; amountPaid: number; dueDate: string | null; payLater: boolean };

/** Spread an amount over invoices oldest-due first; returns paise per invoice id. */
export function allocateOldestFirst(invoices: PayableInvoice[], amount: number): { invoiceId: string; amount: number }[] {
  const sorted = [...invoices].sort((a, b) => (a.dueDate ?? "").localeCompare(b.dueDate ?? "") || a.number.localeCompare(b.number));
  const out: { invoiceId: string; amount: number }[] = [];
  let left = amount;
  for (const inv of sorted) {
    if (left <= 0) break;
    const take = Math.min(left, inv.total - inv.amountPaid);
    if (take > 0) out.push({ invoiceId: inv.id, amount: take });
    left -= take;
  }
  return out;
}

/** Id of the "reminders arrive later" note that the disabled Remind buttons point to. */
export const REMIND_NOTE_ID = "outstanding-remind-note";
