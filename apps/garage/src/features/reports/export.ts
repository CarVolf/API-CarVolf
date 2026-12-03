import { paiseToCsv, toCsv } from "@/lib/csv";
import { PAYMENT_METHOD_OPTIONS } from "@/features/payments/schemas";
import { formatRateBp } from "@/features/settings/settings-schemas";
import type { CollectionsReport, GstReport, SalesReport, StockReport, TurnaroundReport } from "./queries";
import { TURNAROUND_BUCKETS } from "./reports";

/*
 * Report CSVs. Each file opens with a header block (garage, branch, period), then the report's
 * tables separated by blank lines. Money is rupees with two decimals and quantities stay
 * numeric strings, so spreadsheets read numbers; toCsv escapes text a spreadsheet would run.
 */

export type CsvHeader = { report: string; garage: string; branch: string; period: string; from?: string; to?: string; generated: string };

const head = (h: CsvHeader) =>
  toCsv(
    ["Report", h.report],
    [
      ["Garage", h.garage],
      ["Branch", h.branch],
      ["Period", h.period],
      ...(h.from ? [["From", h.from]] : []),
      ...(h.to ? [["To", h.to]] : []),
      ["Generated", h.generated],
    ],
  );
const join = (...blocks: string[]) => blocks.join("\r\n");
const rupees = paiseToCsv;
const methodLabel = (m: string) => PAYMENT_METHOD_OPTIONS.find((o) => o.value === m)?.label ?? m;
/** Minutes → hours with one decimal, for spreadsheets. */
const hours = (min: number | null) => (min === null ? "" : (min / 60).toFixed(1));

export function salesCsv(h: CsvHeader, r: SalesReport): string {
  const t = r.totals;
  return join(
    head(h),
    toCsv(
      ["Date", "Documents", "Services", "Parts", "Other", "Discount", "Taxable Value", "GST", "Total"],
      [
        ...r.days.map((d) => [d.date, d.invoices, rupees(d.services), rupees(d.parts), rupees(d.other), rupees(d.discount), rupees(d.taxable), rupees(d.tax), rupees(d.total)]),
        ["Total", t.invoices, rupees(t.services), rupees(t.parts), rupees(t.other), rupees(t.discount), rupees(t.taxable), rupees(t.tax), rupees(t.total)],
      ],
    ),
    toCsv(["Document Type", "Count"], [["Tax Invoices", t.taxInvoices], ["Payment Memos", t.memos]]),
  );
}

export function collectionsCsv(h: CsvHeader, r: CollectionsReport): string {
  return join(
    head(h),
    toCsv(["Payment Method", "Payments", "Amount"], [...r.byMethod.map((m) => [methodLabel(m.method), m.payments, rupees(m.amount)]), ["Total", r.totals.payments, rupees(r.totals.amount)]]),
    toCsv(["Date", "Payments", "Amount"], r.days.map((d) => [d.date, d.payments, rupees(d.amount)])),
  );
}

export function gstCsv(h: CsvHeader, r: GstReport): string {
  const tax = (x: { taxable: number; cgst: number; sgst: number; igst: number }) => [rupees(x.taxable), rupees(x.cgst), rupees(x.sgst), rupees(x.igst), rupees(x.cgst + x.sgst + x.igst)];
  const cols = ["Taxable Value", "CGST", "SGST", "IGST", "Total Tax"];
  return join(
    head(h),
    toCsv(["GST Rate", ...cols], [...r.byRate.map((x) => [formatRateBp(x.rate), ...tax(x)]), ["Total", ...tax(r.totals)]]),
    toCsv(["Supply Type", "Invoices", ...cols, "Invoice Value"], r.bySupply.map((x) => [x.type === "b2b" ? "B2B (buyer GSTIN)" : "B2C", x.invoices, ...tax(x), rupees(x.total)])),
    toCsv(["HSN/SAC", "GST Rate", "Quantity", ...cols], r.byHsn.map((x) => [x.hsn || "Not set", formatRateBp(x.rate), x.quantity, ...tax(x)])),
  );
}

export function stockCsv(h: CsvHeader, r: StockReport): string {
  return join(
    head(h),
    toCsv(["Category", "Parts", "Value", "Parts Without Purchase Price"], [...r.byCategory.map((c) => [c.category, c.parts, rupees(c.value), c.uncosted]), ["Total", r.totals.parts, rupees(r.totals.value), r.totals.uncosted]]),
    toCsv(
      ["Part Number", "Part", "Category", "Unit", "On Hand", "Purchase Price", "Value"],
      r.rows.map((p) => [p.partNumber, p.name, p.category, p.unit, p.onHand, p.unitCost === null ? "" : rupees(p.unitCost), p.value === null ? "" : rupees(p.value)]),
    ),
  );
}

export function turnaroundCsv(h: CsvHeader, r: TurnaroundReport, fmt: (d: Date) => string): string {
  return join(
    head(h),
    toCsv(
      ["Metric", "Value"],
      [
        ["Vehicles Delivered", r.totals.jobs],
        ["Average Hours", hours(r.totals.avgMinutes)],
        ["Median Hours", hours(r.totals.medianMinutes)],
        ...TURNAROUND_BUCKETS.map((b) => [b.label, r.buckets[b.key]]),
      ],
    ),
    toCsv(
      ["Job ID", "Registration", "Vehicle", "Customer", "Checked In", "Delivered", "Hours"],
      r.rows.map((j) => [j.jobNumber, j.registrationNo, j.vehicle, j.customer, fmt(j.checkedInAt), fmt(j.deliveredAt), hours(j.minutes)]),
    ),
  );
}
