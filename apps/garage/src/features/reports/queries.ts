import "server-only";
import { and, asc, count, desc, eq, gt, inArray, isNull, sql, type SQLWrapper } from "drizzle-orm";
import { customer, invoice, invoiceLine, job, part, payment, stockLevel, vehicle } from "@bms-carvolf/database/schema";
import { db } from "@/server/db";
import type { DbOrTx } from "@/server/db/types";
import type { Range, Scope } from "@/features/overview/queries";
import type { PaymentMethodKey } from "@/features/payments/schemas";
import type { TurnaroundBucket } from "./reports";

/*
 * Reports reads (PR-143). Every function takes the garage and the branches to cover from a
 * caller that has already passed the report's access check and checked the branches against
 * ctx.branches. Aggregates run in SQL; money is paise; dates are India time.
 *
 * Sales and GST count issued documents by issue date (drafts and voided documents are left
 * out); GST covers tax invoices only, since payment memos carry no tax. Collections count
 * payments received (bounced and refunded ones are left out). Turnaround covers visits
 * delivered in the period, from check-in to delivery.
 */

export type { Range, Scope };

const istStart = (d: string) => sql`(${d}::date::timestamp at time zone 'Asia/Kolkata')`;
const inRange = (col: SQLWrapper, r: Range) => sql`${col} >= ${istStart(r.from)} and ${col} < ${istStart(r.to)}`;
const istDay = (col: SQLWrapper) => sql<string>`to_char(${col} at time zone 'Asia/Kolkata', 'YYYY-MM-DD')`;
const sumPaise = (col: SQLWrapper) => sql<string>`coalesce(sum(${col}), 0)`;
const n = (v: string | number | null | undefined) => Number(v ?? 0);

/** Issued documents of the scope in the range. */
const issuedIn = (s: Scope, r: Range) =>
  and(eq(invoice.garageId, s.garageId), inArray(invoice.branchId, s.branchIds), eq(invoice.status, "issued"), inRange(invoice.issuedAt, r));

// ---------- Sales ----------

export type SalesFigures = {
  invoices: number;
  /** Taxable value of service and labour lines. */
  services: number;
  parts: number;
  other: number;
  discount: number;
  taxable: number;
  tax: number;
  total: number;
};
export type SalesDay = SalesFigures & { date: string };
export type SalesReport = { totals: SalesFigures & { taxInvoices: number; memos: number }; days: SalesDay[] };

const blank = (): SalesFigures => ({ invoices: 0, services: 0, parts: 0, other: 0, discount: 0, taxable: 0, tax: 0, total: 0 });

export async function salesReport(s: Scope, r: Range, q: DbOrTx = db): Promise<SalesReport> {
  const day = istDay(invoice.issuedAt);
  const [headers, lines] = await Promise.all([
    q
      .select({
        date: day,
        invoices: count(),
        memos: sql<number>`count(*) filter (where ${invoice.kind} = 'payment_memo')::int`,
        discount: sumPaise(invoice.discount),
        taxable: sumPaise(invoice.taxableAmount),
        tax: sumPaise(sql`${invoice.cgst} + ${invoice.sgst} + ${invoice.igst}`),
        total: sumPaise(invoice.total),
      })
      .from(invoice)
      .where(issuedIn(s, r))
      .groupBy(day)
      .orderBy(day),
    q
      .select({
        date: day,
        services: sumPaise(sql`case when ${invoiceLine.kind} in ('service', 'labour') then ${invoiceLine.taxableAmount} end`),
        parts: sumPaise(sql`case when ${invoiceLine.kind} = 'part' then ${invoiceLine.taxableAmount} end`),
        other: sumPaise(sql`case when ${invoiceLine.kind} = 'other' then ${invoiceLine.taxableAmount} end`),
      })
      .from(invoiceLine)
      .innerJoin(invoice, eq(invoice.id, invoiceLine.invoiceId))
      .where(issuedIn(s, r))
      .groupBy(day),
  ]);
  const byDay = new Map(lines.map((l) => [l.date, l]));
  const totals = { ...blank(), taxInvoices: 0, memos: 0 };
  const days = headers.map((h) => {
    const l = byDay.get(h.date);
    const d: SalesDay = {
      date: h.date,
      invoices: h.invoices,
      services: n(l?.services),
      parts: n(l?.parts),
      other: n(l?.other),
      discount: n(h.discount),
      taxable: n(h.taxable),
      tax: n(h.tax),
      total: n(h.total),
    };
    for (const k of Object.keys(blank()) as (keyof SalesFigures)[]) totals[k] += d[k];
    totals.memos += h.memos;
    return d;
  });
  totals.taxInvoices = totals.invoices - totals.memos;
  return { totals, days };
}

// ---------- Collections ----------

export type CollectionsReport = {
  totals: { payments: number; amount: number };
  byMethod: { method: PaymentMethodKey; payments: number; amount: number }[];
  days: { date: string; payments: number; amount: number }[];
};

export async function collectionsReport(s: Scope, r: Range, q: DbOrTx = db): Promise<CollectionsReport> {
  const where = and(eq(payment.garageId, s.garageId), inArray(payment.branchId, s.branchIds), eq(payment.status, "received"), inRange(payment.receivedAt, r));
  const day = istDay(payment.receivedAt);
  const [methods, days] = await Promise.all([
    q.select({ method: payment.method, payments: count(), amount: sumPaise(payment.amount) }).from(payment).where(where).groupBy(payment.method).orderBy(desc(sql`sum(${payment.amount})`)),
    q.select({ date: day, payments: count(), amount: sumPaise(payment.amount) }).from(payment).where(where).groupBy(day).orderBy(day),
  ]);
  const byMethod = methods.map((m) => ({ method: m.method, payments: m.payments, amount: n(m.amount) }));
  return {
    totals: { payments: byMethod.reduce((t, m) => t + m.payments, 0), amount: byMethod.reduce((t, m) => t + m.amount, 0) },
    byMethod,
    days: days.map((d) => ({ date: d.date, payments: d.payments, amount: n(d.amount) })),
  };
}

// ---------- GST summary ----------

export type TaxFigures = { taxable: number; cgst: number; sgst: number; igst: number };
export type GstReport = {
  totals: TaxFigures & { invoices: number; total: number };
  /** Rate in basis points (1800 = 18%). */
  byRate: (TaxFigures & { rate: number })[];
  /** B2B: the buyer gave a GSTIN; B2C: everyone else. */
  bySupply: (TaxFigures & { type: "b2b" | "b2c"; invoices: number; total: number })[];
  /** HSN/SAC summary; an empty code means the line had none. Quantity is a numeric string. */
  byHsn: (TaxFigures & { hsn: string; rate: number; quantity: string })[];
};

export async function gstReport(s: Scope, r: Range, q: DbOrTx = db): Promise<GstReport> {
  const where = and(issuedIn(s, r), eq(invoice.kind, "tax_invoice"));
  const lineTax = {
    taxable: sumPaise(invoiceLine.taxableAmount),
    cgst: sumPaise(invoiceLine.cgst),
    sgst: sumPaise(invoiceLine.sgst),
    igst: sumPaise(invoiceLine.igst),
  };
  const b2b = sql<boolean>`coalesce(nullif(trim(${invoice.customerGstin}), ''), '') <> ''`;
  const hsn = sql<string>`coalesce(nullif(trim(${invoiceLine.hsnSac}), ''), '')`;
  const [rates, supply, codes] = await Promise.all([
    q.select({ rate: invoiceLine.taxRate, ...lineTax }).from(invoiceLine).innerJoin(invoice, eq(invoice.id, invoiceLine.invoiceId)).where(where).groupBy(invoiceLine.taxRate).orderBy(asc(invoiceLine.taxRate)),
    q
      .select({
        b2b,
        invoices: count(),
        taxable: sumPaise(invoice.taxableAmount),
        cgst: sumPaise(invoice.cgst),
        sgst: sumPaise(invoice.sgst),
        igst: sumPaise(invoice.igst),
        total: sumPaise(invoice.total),
      })
      .from(invoice)
      .where(where)
      .groupBy(b2b),
    q
      .select({ hsn, rate: invoiceLine.taxRate, quantity: sql<string>`coalesce(sum(${invoiceLine.quantity}), 0)::text`, ...lineTax })
      .from(invoiceLine)
      .innerJoin(invoice, eq(invoice.id, invoiceLine.invoiceId))
      .where(where)
      .groupBy(hsn, invoiceLine.taxRate)
      .orderBy(desc(sql`sum(${invoiceLine.taxableAmount})`), hsn),
  ]);
  const tax = (x: { taxable: string; cgst: string; sgst: string; igst: string }): TaxFigures => ({ taxable: n(x.taxable), cgst: n(x.cgst), sgst: n(x.sgst), igst: n(x.igst) });
  const bySupply = (["b2b", "b2c"] as const).map((type) => {
    const row = supply.find((x) => x.b2b === (type === "b2b"));
    return { type, invoices: row?.invoices ?? 0, total: n(row?.total), ...(row ? tax(row) : { taxable: 0, cgst: 0, sgst: 0, igst: 0 }) };
  });
  const totals = bySupply.reduce(
    (t, x) => ({ invoices: t.invoices + x.invoices, total: t.total + x.total, taxable: t.taxable + x.taxable, cgst: t.cgst + x.cgst, sgst: t.sgst + x.sgst, igst: t.igst + x.igst }),
    { invoices: 0, total: 0, taxable: 0, cgst: 0, sgst: 0, igst: 0 },
  );
  return {
    totals,
    byRate: rates.map((x) => ({ rate: n(x.rate), ...tax(x) })),
    bySupply,
    byHsn: codes.map((x) => ({ hsn: x.hsn, rate: n(x.rate), quantity: x.quantity, ...tax(x) })),
  };
}

// ---------- Stock valuation ----------

export type StockRow = {
  partId: string;
  partNumber: string;
  name: string;
  category: string;
  unit: string;
  /** Numeric string, summed over the branches covered. */
  onHand: string;
  /** Purchase price per unit in paise; null when the part has none. */
  unitCost: number | null;
  /** On hand × purchase price, rounded to the paisa; null without a purchase price. */
  value: number | null;
};
export type StockReport = {
  totals: { parts: number; value: number; uncosted: number };
  byCategory: { category: string; parts: number; value: number; uncosted: number }[];
  rows: StockRow[];
  /** Parts in stock beyond `rows` (the page shows the most valuable ones). */
  more: number;
};

/** Parts on hand today at the covered branches, valued at each part's purchase price. */
export async function stockReport(s: Scope, limit: number, q: DbOrTx = db): Promise<StockReport> {
  const onHand = sql<string>`sum(${stockLevel.onHand})`;
  const value = sql<string | null>`round(sum(${stockLevel.onHand}) * ${part.purchasePrice})::bigint`;
  const category = sql<string>`coalesce(nullif(trim(${part.category}), ''), 'Uncategorised')`;
  const where = and(eq(stockLevel.garageId, s.garageId), inArray(stockLevel.branchId, s.branchIds), eq(part.garageId, s.garageId), isNull(part.deletedAt), gt(stockLevel.onHand, "0"));
  const perPart = q
    .select({ partId: part.id, category: category.as("category"), value: value.as("value") })
    .from(stockLevel)
    .innerJoin(part, eq(part.id, stockLevel.partId))
    .where(where)
    .groupBy(part.id)
    .as("per_part");
  const [cats, rows] = await Promise.all([
    q
      .select({
        category: perPart.category,
        parts: count(),
        value: sql<string>`coalesce(sum(${perPart.value}), 0)`,
        uncosted: sql<number>`count(*) filter (where ${perPart.value} is null)::int`,
      })
      .from(perPart)
      .groupBy(perPart.category)
      .orderBy(desc(sql`coalesce(sum(${perPart.value}), 0)`), perPart.category),
    q
      .select({ partId: part.id, partNumber: part.partNumber, name: part.name, category, unit: part.unit, onHand, unitCost: part.purchasePrice, value })
      .from(stockLevel)
      .innerJoin(part, eq(part.id, stockLevel.partId))
      .where(where)
      .groupBy(part.id)
      .orderBy(sql`${value} desc nulls last`, part.name)
      .limit(limit),
  ]);
  const byCategory = cats.map((c) => ({ category: c.category, parts: c.parts, value: n(c.value), uncosted: c.uncosted }));
  const totals = byCategory.reduce((t, c) => ({ parts: t.parts + c.parts, value: t.value + c.value, uncosted: t.uncosted + c.uncosted }), { parts: 0, value: 0, uncosted: 0 });
  return {
    totals,
    byCategory,
    rows: rows.map((x) => ({ ...x, unitCost: x.unitCost ?? null, value: x.value === null ? null : n(x.value) })),
    more: Math.max(0, totals.parts - rows.length),
  };
}

// ---------- Job turnaround ----------

export type TurnaroundRow = {
  jobId: string;
  jobNumber: string;
  registrationNo: string;
  vehicle: string;
  customer: string;
  checkedInAt: Date;
  deliveredAt: Date;
  minutes: number;
};
export type TurnaroundReport = {
  totals: { jobs: number; avgMinutes: number | null; medianMinutes: number | null };
  buckets: Record<TurnaroundBucket, number>;
  /** Slowest first. */
  rows: TurnaroundRow[];
};

/** Visits delivered in the range, timed from check-in to delivery. */
export async function turnaroundReport(s: Scope, r: Range, limit: number, q: DbOrTx = db): Promise<TurnaroundReport> {
  const where = and(eq(job.garageId, s.garageId), inArray(job.branchId, s.branchIds), eq(job.stage, "delivered"), inRange(job.closedAt, r));
  const minutes = sql<string>`extract(epoch from (${job.closedAt} - ${job.checkedInAt})) / 60`;
  const [[agg], rows] = await Promise.all([
    q
      .select({
        jobs: count(),
        avg: sql<string | null>`avg(${minutes})`,
        median: sql<string | null>`percentile_cont(0.5) within group (order by ${minutes})`,
        d1: sql<number>`count(*) filter (where ${minutes} <= 1440)::int`,
        d3: sql<number>`count(*) filter (where ${minutes} > 1440 and ${minutes} <= 4320)::int`,
        d7: sql<number>`count(*) filter (where ${minutes} > 4320 and ${minutes} <= 10080)::int`,
        more: sql<number>`count(*) filter (where ${minutes} > 10080)::int`,
      })
      .from(job)
      .where(where),
    q
      .select({
        jobId: job.id,
        jobNumber: job.jobNumber,
        registrationNo: vehicle.registrationNo,
        vehicle: sql<string>`concat_ws(' ', ${vehicle.make}, ${vehicle.model}, ${vehicle.variant})`,
        customer: customer.name,
        checkedInAt: job.checkedInAt,
        deliveredAt: job.closedAt,
        minutes,
      })
      .from(job)
      .innerJoin(vehicle, eq(vehicle.id, job.vehicleId))
      .innerJoin(customer, eq(customer.id, job.customerId))
      .where(where)
      .orderBy(desc(minutes), job.jobNumber)
      .limit(limit),
  ]);
  const opt = (v: string | null | undefined) => (v === null || v === undefined ? null : Math.round(Number(v)));
  return {
    totals: { jobs: agg?.jobs ?? 0, avgMinutes: opt(agg?.avg), medianMinutes: opt(agg?.median) },
    buckets: { d1: agg?.d1 ?? 0, d3: agg?.d3 ?? 0, d7: agg?.d7 ?? 0, more: agg?.more ?? 0 },
    // where() keeps only delivered visits closed in the range, so closedAt is set.
    rows: rows.map((x) => ({ ...x, deliveredAt: x.deliveredAt!, minutes: Math.round(Number(x.minutes)) })),
  };
}
