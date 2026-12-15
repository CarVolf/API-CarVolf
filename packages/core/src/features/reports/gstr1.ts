import { gstinChecksumValid } from "../../lib/validation";
import { fromMilli, toMilli } from "../../lib/quantity";

/*
 * GSTR-1 tables from issued tax invoices (PR-082, FR-190). Pure: the query hands over one row
 * per invoice line and one per numbered tax invoice (issued or voided), and this file sorts
 * them into the return's tables the way the GST portal and the offline tool expect them:
 *
 *   4A  B2B      buyer gave a GSTIN; one row per invoice and rate
 *   5   B2CL     no GSTIN, inter-state, invoice value over B2CL_LIMIT; one row per invoice and rate
 *   7   B2CS     every other B2C supply, added up by place of supply and rate
 *   8   Nil      0% lines (nil rated), split inter/intra-state × registered/unregistered buyer
 *   12  HSN      by HSN/SAC, UQC and rate, B2B and B2C reported separately
 *   13  Docs     invoice number series with the count cancelled
 *
 * 0% lines go to table 8, not to 4A/5/7, and still count in table 12. Credit and debit notes
 * (9B) are not built yet (PR-080), so those tables are always empty.
 */

/** B2CL covers inter-state B2C invoices above ₹1,00,000 (limit since 1 Aug 2024; was ₹2,50,000). */
export const B2CL_LIMIT = 100_000_00;

export type TaxFigures = { taxable: number; cgst: number; sgst: number; igst: number };

/** One invoice line with its invoice's header fields (what the query returns). */
export type GstLine = TaxFigures & {
  invoiceId: string;
  number: string;
  /** Issue date in India time, YYYY-MM-DD. */
  date: string;
  customerName: string;
  /** Trimmed and upper-cased; null for B2C. */
  gstin: string | null;
  sellerGstin: string | null;
  /** Place of supply; the branch's state when the invoice has none. Null when neither is set. */
  pos: { code: string; name: string } | null;
  posFromBranch: boolean;
  interState: boolean;
  reverseCharge: boolean;
  /** Invoice value (total after round-off), paise. */
  invoiceValue: number;
  kind: "service" | "part" | "labour" | "other";
  hsn: string | null;
  quantity: string;
  unit: string;
  /** Basis points: 1800 = 18%. */
  rate: number;
};

/** A numbered tax invoice issued in the period, voided or not (table 13). */
export type GstDocument = { number: string; voided: boolean };

export type InvoiceRow = TaxFigures & {
  invoiceId: string;
  number: string;
  date: string;
  customerName: string;
  gstin: string | null;
  pos: string;
  reverseCharge: boolean;
  invoiceValue: number;
  rate: number;
};
export type B2csRow = TaxFigures & { pos: string; rate: number };
export type NilRow = { key: "inter_reg" | "intra_reg" | "inter_unreg" | "intra_unreg"; label: string; amount: number };
export type HsnRow = TaxFigures & { hsn: string; uqc: string; quantity: string; rate: number; total: number };
export type DocSeries = { prefix: string; from: string; to: string; total: number; cancelled: number };
export type GstIssue = { invoiceId: string | null; number: string | null; problem: string };

export type GstReport = {
  totals: TaxFigures & { invoices: number; total: number };
  byRate: (TaxFigures & { rate: number })[];
  /** Seller GSTINs on the invoices covered. GSTR-1 is filed per GSTIN, so more than one means: pick one branch. */
  sellerGstins: string[];
  b2b: InvoiceRow[];
  b2cl: InvoiceRow[];
  b2cs: B2csRow[];
  nil: NilRow[];
  hsnB2b: HsnRow[];
  hsnB2c: HsnRow[];
  docs: DocSeries[];
  issues: GstIssue[];
};

export const NIL_LABELS: Record<NilRow["key"], string> = {
  inter_reg: "Inter-State supplies to registered persons",
  intra_reg: "Intra-State supplies to registered persons",
  inter_unreg: "Inter-State supplies to unregistered persons",
  intra_unreg: "Intra-State supplies to unregistered persons",
};

/** Part units → GST Unique Quantity Codes. Services report "NA" with quantity 0. */
const UQC: Record<string, string> = {
  nos: "NOS-NUMBERS",
  piece: "PCS-PIECES",
  litre: "LTR-LITRES",
  can: "CAN-CANS",
  set: "SET-SETS",
  pair: "PRS-PAIRS",
  kg: "KGS-KILOGRAMS",
};
export const SERVICE_UQC = "NA";

const isService = (l: Pick<GstLine, "kind" | "hsn">) => l.kind === "service" || l.kind === "labour" || (l.hsn ?? "").startsWith("99");
export const uqcFor = (l: Pick<GstLine, "kind" | "hsn" | "unit">) => (isService(l) ? SERVICE_UQC : (UQC[l.unit] ?? "OTH-OTHERS"));

/** "08-Rajasthan", the place-of-supply form the portal uses. */
export const posLabel = (pos: GstLine["pos"]) => (pos ? `${pos.code}-${pos.name}` : "");

const zero = (): TaxFigures => ({ taxable: 0, cgst: 0, sgst: 0, igst: 0 });
const add = (t: TaxFigures, x: TaxFigures) => {
  t.taxable += x.taxable;
  t.cgst += x.cgst;
  t.sgst += x.sgst;
  t.igst += x.igst;
};

function group<T>(map: Map<string, T>, key: string, make: () => T): T {
  let v = map.get(key);
  if (!v) map.set(key, (v = make()));
  return v;
}

/** Number series for table 13: "INV-2026-0418" → prefix "INV-2026-", serial 418. */
export function splitDocNumber(n: string): { prefix: string; serial: number | null } {
  const m = /^(.*?)(\d+)$/.exec(n);
  return m ? { prefix: m[1]!, serial: Number(m[2]) } : { prefix: n, serial: null };
}

export function buildGstr1(lines: GstLine[], documents: GstDocument[]): GstReport {
  const invoices = new Map<string, GstLine[]>();
  for (const l of lines) group(invoices, l.invoiceId, () => []).push(l);

  const totals = { ...zero(), invoices: invoices.size, total: 0 };
  const byRate = new Map<string, TaxFigures & { rate: number }>();
  const b2b: InvoiceRow[] = [];
  const b2cl: InvoiceRow[] = [];
  const b2cs = new Map<string, B2csRow>();
  const nil = new Map<NilRow["key"], number>();
  const hsn = { b2b: new Map<string, HsnRow>(), b2c: new Map<string, HsnRow>() };
  const sellers = new Set<string>();
  const issues: GstIssue[] = [];
  let missingHsn = 0;
  let shortHsn = 0;

  for (const [invoiceId, ls] of invoices) {
    const h = ls[0]!;
    totals.total += h.invoiceValue;
    if (h.sellerGstin) sellers.add(h.sellerGstin);
    else issues.push({ invoiceId, number: h.number, problem: "No seller GSTIN on the invoice. Add the branch GSTIN in Settings before the next invoice." });
    const registered = !!h.gstin;
    if (registered && !gstinChecksumValid(h.gstin!)) issues.push({ invoiceId, number: h.number, problem: `Buyer GSTIN ${h.gstin} fails the check digit. The portal will reject this row.` });
    if (!h.pos) issues.push({ invoiceId, number: h.number, problem: "No place of supply, and the branch has no state. Set the branch state in Settings." });
    else if (h.posFromBranch) issues.push({ invoiceId, number: h.number, problem: `No place of supply on the invoice; reported as the branch state (${posLabel(h.pos)}).` });

    // Per rate within the invoice: 4A and 5 report one row per invoice and rate.
    const rates = new Map<string, TaxFigures>();
    for (const l of ls) {
      add(totals, l);
      add(group(byRate, String(l.rate), () => ({ ...zero(), rate: l.rate })), l);
      if (l.rate === 0) {
        const key = `${h.interState ? "inter" : "intra"}_${registered ? "reg" : "unreg"}` as NilRow["key"];
        nil.set(key, (nil.get(key) ?? 0) + l.taxable);
      } else add(group(rates, String(l.rate), zero), l);

      const code = (l.hsn ?? "").trim();
      if (!code) missingHsn++;
      else if (code.length < 4) shortHsn++;
      const uqc = uqcFor(l);
      const service = uqc === SERVICE_UQC;
      const row = group(registered ? hsn.b2b : hsn.b2c, `${code}|${uqc}|${l.rate}`, () => ({ ...zero(), hsn: code, uqc, quantity: "0", rate: l.rate, total: 0 }));
      add(row, l);
      row.total += l.taxable + l.cgst + l.sgst + l.igst;
      if (!service) row.quantity = fromMilli(toMilli(row.quantity) + toMilli(l.quantity));
    }

    const b2cLarge = !registered && h.interState && h.invoiceValue > B2CL_LIMIT;
    for (const [rate, t] of rates) {
      const inv: InvoiceRow = {
        invoiceId,
        number: h.number,
        date: h.date,
        customerName: h.customerName,
        gstin: h.gstin,
        pos: posLabel(h.pos),
        reverseCharge: h.reverseCharge,
        invoiceValue: h.invoiceValue,
        rate: Number(rate),
        ...t,
      };
      if (registered) b2b.push(inv);
      else if (b2cLarge) b2cl.push(inv);
      else add(group(b2cs, `${inv.pos}|${rate}`, () => ({ ...zero(), pos: inv.pos, rate: Number(rate) })), t);
    }
  }

  if (missingHsn) issues.push({ invoiceId: null, number: null, problem: `${missingHsn} invoice ${missingHsn === 1 ? "line has" : "lines have"} no HSN or SAC code. Table 12 needs one on every line; add it on the part or service.` });
  if (shortHsn) issues.push({ invoiceId: null, number: null, problem: `${shortHsn} invoice ${shortHsn === 1 ? "line has" : "lines have"} an HSN or SAC code under 4 digits. Use at least 4 digits (6 above ₹5 crore turnover).` });
  if (sellers.size > 1) issues.push({ invoiceId: null, number: null, problem: `These invoices carry ${sellers.size} seller GSTINs. GSTR-1 is filed per GSTIN: pick one branch.` });

  const byInvoice = (a: InvoiceRow, b: InvoiceRow) => a.date.localeCompare(b.date) || a.number.localeCompare(b.number, "en", { numeric: true }) || a.rate - b.rate;
  const hsnRows = (m: Map<string, HsnRow>) => [...m.values()].sort((a, b) => a.hsn.localeCompare(b.hsn) || a.rate - b.rate || a.uqc.localeCompare(b.uqc));

  return {
    totals,
    byRate: [...byRate.values()].sort((a, b) => a.rate - b.rate),
    sellerGstins: [...sellers].sort(),
    b2b: b2b.sort(byInvoice),
    b2cl: b2cl.sort(byInvoice),
    b2cs: [...b2cs.values()].sort((a, b) => a.pos.localeCompare(b.pos) || a.rate - b.rate),
    nil: (Object.keys(NIL_LABELS) as NilRow["key"][]).map((key) => ({ key, label: NIL_LABELS[key], amount: nil.get(key) ?? 0 })),
    hsnB2b: hsnRows(hsn.b2b),
    hsnB2c: hsnRows(hsn.b2c),
    docs: docSeries(documents),
    issues,
  };
}

/** Table 13: each number series with its first and last serial, count and cancelled count. */
export function docSeries(documents: GstDocument[]): DocSeries[] {
  const series = new Map<string, { docs: { number: string; serial: number }[]; cancelled: number }>();
  for (const d of documents) {
    const { prefix, serial } = splitDocNumber(d.number);
    const s = group(series, prefix, () => ({ docs: [], cancelled: 0 }));
    s.docs.push({ number: d.number, serial: serial ?? 0 });
    if (d.voided) s.cancelled++;
  }
  return [...series.entries()]
    .map(([prefix, s]) => {
      s.docs.sort((a, b) => a.serial - b.serial);
      return { prefix, from: s.docs[0]!.number, to: s.docs.at(-1)!.number, total: s.docs.length, cancelled: s.cancelled };
    })
    .sort((a, b) => a.prefix.localeCompare(b.prefix));
}

/** GSTR-1 tables the report downloads one by one, as the offline tool's CSV import takes them. */
export const GSTR1_SECTIONS = [
  { key: "b2b", table: "4A", label: "B2B Invoices", file: "b2b" },
  { key: "b2cl", table: "5", label: "B2C Large", file: "b2cl" },
  { key: "b2cs", table: "7", label: "B2C Small", file: "b2cs" },
  { key: "exemp", table: "8", label: "Nil Rated", file: "exemp" },
  { key: "hsnb2b", table: "12", label: "HSN Summary (B2B)", file: "hsn-b2b" },
  { key: "hsnb2c", table: "12", label: "HSN Summary (B2C)", file: "hsn-b2c" },
  { key: "docs", table: "13", label: "Documents Issued", file: "docs" },
] as const;
export type Gstr1Section = (typeof GSTR1_SECTIONS)[number]["key"];
export const isGstr1Section = (v: string | null | undefined): v is Gstr1Section => GSTR1_SECTIONS.some((s) => s.key === v);

/** Rows each table carries for this report (for the summary and to grey out empty downloads). */
export function sectionRows(r: GstReport, key: Gstr1Section): number {
  switch (key) {
    case "b2b":
      return r.b2b.length;
    case "b2cl":
      return r.b2cl.length;
    case "b2cs":
      return r.b2cs.length;
    case "exemp":
      return r.nil.filter((x) => x.amount !== 0).length;
    case "hsnb2b":
      return r.hsnB2b.length;
    case "hsnb2c":
      return r.hsnB2c.length;
    case "docs":
      return r.docs.length;
  }
}
