/**
 * Money maths in paise (integers). Tax rates in basis points (18% = 1800).
 * See docs/architecture/data-model.md §6.
 */

export type LineInput = {
  /** Decimal quantity (litres allowed). */
  quantity: number;
  unitPrice: number; // paise
  discount?: number; // paise, whole line
  taxRate?: number; // bp
};

export type LineAmounts = {
  taxableAmount: number;
  taxAmount: number;
  cgst: number;
  sgst: number;
  igst: number;
  total: number;
};

/** Round half away from zero to a whole paisa. */
export function roundPaise(value: number): number {
  return value < 0 ? -Math.round(-value) : Math.round(value);
}

export function splitTax(tax: number, interState: boolean) {
  if (interState) return { cgst: 0, sgst: 0, igst: tax };
  const cgst = Math.floor(tax / 2);
  return { cgst, sgst: tax - cgst, igst: 0 }; // odd paisa goes to SGST so halves always add up
}

export function lineAmounts(line: LineInput, interState = false): LineAmounts {
  if (line.quantity < 0 || line.unitPrice < 0) throw new RangeError("Quantity and price must be non-negative");
  const gross = roundPaise(line.quantity * line.unitPrice);
  const discount = Math.min(Math.max(line.discount ?? 0, 0), gross);
  const taxableAmount = gross - discount;
  const taxAmount = roundPaise((taxableAmount * (line.taxRate ?? 0)) / 10_000);
  return { taxableAmount, taxAmount, ...splitTax(taxAmount, interState), total: taxableAmount + taxAmount };
}

export type DocumentTotals = {
  subtotal: number;
  discount: number;
  taxableAmount: number;
  cgst: number;
  sgst: number;
  igst: number;
  taxTotal: number;
  roundOff: number;
  total: number;
};

/** Totals for an invoice/estimate; the grand total is rounded to the rupee with an explicit round-off. */
export function documentTotals(lines: LineInput[], interState = false): DocumentTotals {
  let subtotal = 0;
  let discount = 0;
  let taxableAmount = 0;
  let cgst = 0;
  let sgst = 0;
  let igst = 0;
  for (const line of lines) {
    const a = lineAmounts(line, interState);
    const gross = roundPaise(line.quantity * line.unitPrice);
    subtotal += gross;
    discount += gross - a.taxableAmount;
    taxableAmount += a.taxableAmount;
    cgst += a.cgst;
    sgst += a.sgst;
    igst += a.igst;
  }
  const taxTotal = cgst + sgst + igst;
  const exact = taxableAmount + taxTotal;
  const total = Math.round(exact / 100) * 100;
  return { subtotal, discount, taxableAmount, cgst, sgst, igst, taxTotal, roundOff: total - exact, total };
}

/** "₹1,23,456.50" → 12345650 paise. Accepts plain numbers in rupees. */
export function rupeesToPaise(rupees: number | string): number {
  const n = typeof rupees === "number" ? rupees : Number(String(rupees).replace(/[₹,\s]/g, ""));
  if (!Number.isFinite(n)) throw new RangeError(`Not an amount: ${rupees}`);
  return Math.round(n * 100);
}

const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve",
  "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function belowHundred(n: number): string {
  return n < 20 ? ONES[n]! : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ""}`;
}

function belowThousand(n: number): string {
  const h = Math.floor(n / 100);
  const rest = n % 100;
  return [h ? `${ONES[h]} Hundred` : "", rest ? belowHundred(rest) : ""].filter(Boolean).join(" ");
}

/** Indian system: Crore, Lakh, Thousand. */
export function numberToIndianWords(n: number): string {
  if (!Number.isInteger(n) || n < 0) throw new RangeError("Expected a non-negative integer");
  if (n === 0) return "Zero";
  const parts: string[] = [];
  const crore = Math.floor(n / 1_00_00_000);
  const lakh = Math.floor((n % 1_00_00_000) / 1_00_000);
  const thousand = Math.floor((n % 1_00_000) / 1000);
  const rest = n % 1000;
  if (crore) parts.push(`${numberToIndianWords(crore)} Crore`);
  if (lakh) parts.push(`${belowHundred(lakh)} Lakh`);
  if (thousand) parts.push(`${belowHundred(thousand)} Thousand`);
  if (rest) parts.push(belowThousand(rest));
  return parts.join(" ");
}

/** 1162350 paise → "Rupees Eleven Thousand Six Hundred Twenty Three and Fifty Paise Only". */
export function amountInWords(paise: number): string {
  const rupees = Math.floor(paise / 100);
  const p = paise % 100;
  return `Rupees ${numberToIndianWords(rupees)}${p ? ` and ${belowHundred(p)} Paise` : ""} Only`;
}
