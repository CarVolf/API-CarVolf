import { z } from "zod";

import { documentTotals, lineAmounts, type DocumentTotals } from "@/lib/money";
import { fromMilli, toMilli } from "@/lib/quantity";
import { gstinChecksumValid, optionalText } from "@/lib/validation";
import { lineGross, paiseToInput } from "@/features/estimates/schemas";
import { parseRupees } from "@/features/payments/schemas";

/*
 * Invoice shapes shared by the builder (client), the actions and the service (server), plus the
 * pure money maths. No server imports.
 *
 * Money is paise, tax rates basis points, quantities decimal strings. Discounts are per line
 * (rupees off that line) and GST is charged on the discounted value. GST off makes the
 * document a Payment Memo: every line is charged, and stored, at 0%.
 */

export const LINE_KINDS = ["service", "part", "labour", "other"] as const;
export type InvoiceLineKind = (typeof LINE_KINDS)[number];
export const LINE_KIND_LABELS: Record<InvoiceLineKind, string> = { service: "Service", part: "Part", labour: "Labour", other: "Other" };

export const INVOICE_KINDS = ["tax_invoice", "payment_memo"] as const;
export type InvoiceKind = (typeof INVOICE_KINDS)[number];
export const INVOICE_KIND_LABELS: Record<InvoiceKind, string> = { tax_invoice: "Tax Invoice", payment_memo: "Payment Memo" };

/** What a list row shows: a draft or void invoice has no payment status. */
export type InvoiceDisplay = "draft" | "void" | "paid" | "partial" | "unpaid";

/** List filters, in the order shown. "overdue" is derived (issued, unpaid, past the due date). */
export const INVOICE_FILTERS = ["draft", "unpaid", "partial", "paid", "overdue", "void"] as const;
export type InvoiceFilter = (typeof INVOICE_FILTERS)[number];

export function invoiceDisplay(inv: { status: "draft" | "issued" | "void"; paymentStatus: "unpaid" | "partial" | "paid" }): InvoiceDisplay {
  if (inv.status === "draft") return "draft";
  if (inv.status === "void") return "void";
  return inv.paymentStatus;
}

/** Document title: drafts have no number yet. */
export function invoiceLabel(inv: { number: string | null; kind: InvoiceKind }): string {
  return inv.number ?? (inv.kind === "payment_memo" ? "Draft Payment Memo" : "Draft Invoice");
}

/**
 * UPI deep link for "Scan to Pay" with the exact amount due. Payee name and note are
 * URL-encoded; the amount is rupees with two decimals.
 */
export function upiPayUrl(upiId: string, payeeName: string, paise: number, note: string): string {
  const q = [
    `pa=${encodeURIComponent(upiId.trim())}`,
    `pn=${encodeURIComponent(payeeName)}`,
    `am=${(paise / 100).toFixed(2)}`,
    "cu=INR",
    `tn=${encodeURIComponent(note)}`,
  ];
  return `upi://pay?${q.join("&")}`;
}

// ---------- Form ----------

const taxRateBp = z
  .string()
  .trim()
  .refine((v) => /^\d{1,4}$/.test(v) && Number(v) <= 10_000, "Choose a GST rate.");

const isUuid = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const qtyOk = (v: string) => /^\d+(\.\d{1,3})?$/.test(v) && toMilli(v) > 0;

export const invoiceLineSchema = z
  .object({
    kind: z.enum(LINE_KINDS),
    /** Builder only: false = a service picked from the catalogue, true/absent = typed by hand. */
    custom: z.boolean().optional(),
    /** "" for a custom line. */
    garageServiceId: z.string().trim(),
    /** "" unless a part from inventory. */
    partId: z.string().trim(),
    description: z.string().trim().min(1, "Describe the item.").max(200, "Keep it under 200 characters."),
    hsnSac: z
      .string()
      .trim()
      .refine((v) => /^(\d{4}|\d{6}|\d{8})?$/.test(v), "HSN/SAC is 4, 6 or 8 digits."),
    quantity: z.string().trim(),
    unit: z.string().trim().max(20),
    unitPrice: z.string().trim(),
    discount: z.string().trim(),
    taxRate: taxRateBp,
  })
  .superRefine((v, ctx) => {
    if (v.kind === "service" && v.custom === false && !v.garageServiceId) ctx.addIssue({ code: "custom", path: ["garageServiceId"], message: "Choose a service." });
    else if (v.garageServiceId && !isUuid(v.garageServiceId)) ctx.addIssue({ code: "custom", path: ["garageServiceId"], message: "Choose a service." });
    if (v.kind === "part" && !v.partId && !v.description) ctx.addIssue({ code: "custom", path: ["partId"], message: "Choose a part from inventory." });
    else if (v.partId && !isUuid(v.partId)) ctx.addIssue({ code: "custom", path: ["partId"], message: "Choose a part from inventory." });
    if (!qtyOk(v.quantity)) ctx.addIssue({ code: "custom", path: ["quantity"], message: "Enter a quantity above 0 (up to 3 decimals)." });
    const price = parseRupees(v.unitPrice);
    if (price === undefined) ctx.addIssue({ code: "custom", path: ["unitPrice"], message: "Enter the price in rupees, e.g. 450 or 450.50." });
    const discount = v.discount ? parseRupees(v.discount) : 0;
    if (discount === undefined) ctx.addIssue({ code: "custom", path: ["discount"], message: "Enter the discount in rupees, e.g. 50." });
    else if (price !== undefined && qtyOk(v.quantity) && discount > lineGross({ quantity: v.quantity, unitPrice: price })) {
      ctx.addIssue({ code: "custom", path: ["discount"], message: "The discount is more than the line amount." });
    }
  })
  .transform((v) => ({
    kind: v.kind,
    garageServiceId: v.kind === "part" ? null : v.garageServiceId || null,
    partId: v.kind === "part" ? v.partId || null : null,
    description: v.description,
    hsnSac: v.hsnSac || null,
    quantity: fromMilli(toMilli(v.quantity)),
    unit: v.unit || "nos",
    unitPrice: parseRupees(v.unitPrice)!,
    discount: v.discount ? parseRupees(v.discount)! : 0,
    taxRate: Number(v.taxRate),
  }));

export const invoiceSchema = z
  .object({
    /** Counter sales only; a job invoice keeps the job's customer and vehicle. */
    customerId: z.string().trim(),
    vehicleId: z.string().trim(),
    /** Set by the page: job invoices may carry part lines without an inventory part. */
    jobInvoice: z.boolean(),
    customerGstin: z
      .string()
      .trim()
      .transform((v) => v.toUpperCase())
      .refine((v) => !v || gstinChecksumValid(v), "Enter a valid 15-character GSTIN.")
      .transform((v) => v || null),
    placeOfSupplyStateId: z.string().trim().refine(isUuid, "Choose the place of supply."),
    withGst: z.boolean(),
    lines: z.array(invoiceLineSchema).max(150, "Keep the invoice under 150 lines."),
    dueDate: z
      .string()
      .trim()
      .refine((v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v), "Choose a valid date.")
      .transform((v) => v || null),
    notes: optionalText(2000),
    terms: optionalText(2000),
    /** draft = Save Draft; issue = Save and Issue. */
    intent: z.enum(["draft", "issue"]),
  })
  .superRefine((v, ctx) => {
    if (!v.jobInvoice && !isUuid(v.customerId)) ctx.addIssue({ code: "custom", path: ["customerId"], message: "Choose the customer." });
    if (v.vehicleId && !isUuid(v.vehicleId)) ctx.addIssue({ code: "custom", path: ["vehicleId"], message: "Choose one of the customer's vehicles." });
    if (v.lines.length === 0) ctx.addIssue({ code: "custom", path: ["lines"], message: "Add at least one service or part." });
    const seen = new Set<string>();
    v.lines.forEach((l, i) => {
      if (l.kind !== "part") return;
      if (!l.partId) {
        if (!v.jobInvoice) ctx.addIssue({ code: "custom", path: ["lines", i, "partId"], message: "Choose a part from inventory." });
        return;
      }
      if (seen.has(l.partId)) ctx.addIssue({ code: "custom", path: ["lines", i, "partId"], message: "This part is already on the invoice. Change that line's quantity instead." });
      seen.add(l.partId);
    });
  });

export type InvoiceInput = z.input<typeof invoiceSchema>;
export type InvoiceValues = z.output<typeof invoiceSchema>;
export type InvoiceLineInput = z.input<typeof invoiceLineSchema>;
export type InvoiceLineDraft = z.output<typeof invoiceLineSchema>;

export const voidSchema = z.object({
  reason: z.string().trim().min(3, "Give a reason for voiding, e.g. Wrong customer.").max(300, "Keep the reason under 300 characters."),
});
export type VoidInput = z.input<typeof voidSchema>;

export const issueSchema = z.object({
  dueDate: z
    .string()
    .trim()
    .refine((v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v), "Choose a valid date."),
});
export type IssueInput = z.input<typeof issueSchema>;

// ---------- Money ----------

export type PricedInvoiceLine = {
  taxRate: number;
  taxableAmount: number;
  taxAmount: number;
  cgst: number;
  sgst: number;
  igst: number;
  total: number;
};

const qtyNumber = (q: string) => toMilli(q) / 1000;

/** Price every line and the document. Without GST every line is charged at 0%. */
export function priceInvoice(
  lines: { quantity: string; unitPrice: number; discount: number; taxRate: number }[],
  opts: { withGst: boolean; interState: boolean },
): { lines: PricedInvoiceLine[]; totals: DocumentTotals } {
  const charged = lines.map((l) => ({ quantity: qtyNumber(l.quantity), unitPrice: l.unitPrice, discount: l.discount, taxRate: opts.withGst ? l.taxRate : 0 }));
  return {
    lines: charged.map((l) => ({ taxRate: l.taxRate, ...lineAmounts(l, opts.interState) })),
    totals: documentTotals(charged, opts.interState),
  };
}

/** GST rate split by slab for the tax summary on the printed invoice. */
export function taxBySlab(lines: { taxRate: number; taxableAmount: number; cgst: number; sgst: number; igst: number }[]) {
  const by = new Map<number, { rate: number; taxable: number; cgst: number; sgst: number; igst: number }>();
  for (const l of lines) {
    const s = by.get(l.taxRate) ?? { rate: l.taxRate, taxable: 0, cgst: 0, sgst: 0, igst: 0 };
    s.taxable += l.taxableAmount;
    s.cgst += l.cgst;
    s.sgst += l.sgst;
    s.igst += l.igst;
    by.set(l.taxRate, s);
  }
  return [...by.values()].sort((a, b) => a.rate - b.rate);
}

/** Builder values from saved lines. Payment memo lines are stored at 0%, so the catalogue rate is offered again. */
export function linesToInput(
  lines: { kind: InvoiceLineKind; garageServiceId: string | null; partId: string | null; description: string; hsnSac: string | null; quantity: string; unit: string; unitPrice: number; discount: number; taxRate: number }[],
  withGst: boolean,
  catalogueRate: (l: { partId: string | null; garageServiceId: string | null }) => number | undefined,
): InvoiceLineInput[] {
  return lines.map((l) => ({
    kind: l.kind,
    custom: !l.garageServiceId,
    garageServiceId: l.garageServiceId ?? "",
    partId: l.partId ?? "",
    description: l.description,
    hsnSac: l.hsnSac ?? "",
    quantity: fromMilli(toMilli(l.quantity)),
    unit: l.unit,
    unitPrice: paiseToInput(l.unitPrice),
    discount: l.discount ? paiseToInput(l.discount) : "",
    taxRate: String(withGst ? l.taxRate : (catalogueRate(l) ?? 1800)),
  }));
}

export function blankLine(kind: InvoiceLineKind): InvoiceLineInput {
  return { kind, custom: true, garageServiceId: "", partId: "", description: "", hsnSac: "", quantity: "1", unit: "nos", unitPrice: "", discount: "", taxRate: "1800" };
}
