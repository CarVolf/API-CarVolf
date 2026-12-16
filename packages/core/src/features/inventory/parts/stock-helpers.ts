import { fromMilli, toMilli } from "../../../lib/quantity";

/** Pure helpers shared by the parts screens and their tests (no DB, no server-only). */

export type StockStatusKey = "in_stock" | "low_stock" | "out_of_stock";

/** Out at or below zero available; low at or below the reorder level; otherwise in stock. */
export function stockStatusOf(available: string | number, reorderLevel: string | number | null | undefined): StockStatusKey {
  const a = toMilli(available);
  if (a <= 0) return "out_of_stock";
  const r = reorderLevel == null || reorderLevel === "" ? 0 : toMilli(reorderLevel);
  return a <= r ? "low_stock" : "in_stock";
}

/**
 * What staff see for a part's stock. Garages that count stock (trackQuantity on): the quantity and
 * In / Low / Out of Stock from it. Garages that don't: In Stock or Out of Stock as marked by hand
 * (part.is_available), and never a quantity.
 */
export type StockView = { status: StockStatusKey; quantity: string | null };
export function stockView(
  row: { available: string | number; reorderLevel?: string | number | null; isAvailable?: boolean | null },
  trackQuantity: boolean,
): StockView {
  if (!trackQuantity) return { status: row.isAvailable === false ? "out_of_stock" : "in_stock", quantity: null };
  return { status: stockStatusOf(row.available, row.reorderLevel), quantity: String(row.available) };
}

/**
 * A part as a picker sees it (job cards, estimates, inspections, counter sale, POs). Built on the
 * server: garages that don't count stock get available "0" and inStock from the hand-set flag.
 */
export type StockOption = { available: string; inStock: boolean; trackQuantity: boolean };
export function stockOption(available: string | null | undefined, isAvailable: boolean, trackQuantity: boolean): StockOption {
  if (!trackQuantity) return { available: "0", inStock: isAvailable, trackQuantity };
  const a = available ?? "0";
  let inStock = false;
  try {
    inStock = toMilli(a) > 0;
  } catch {
    inStock = false;
  }
  return { available: a, inStock, trackQuantity };
}

/** "3 nos available" / "Out of stock" when the garage counts stock; "In stock" / "Out of stock" when it doesn't. */
export function stockLabel(o: StockOption, formatQuantity: (q: string) => string): string {
  if (!o.inStock) return "Out of stock";
  return o.trackQuantity ? `${formatQuantity(o.available)} available` : "In stock";
}

/** How much of `wanted` (milli) the stock can't cover; always 0 when the garage doesn't count stock. */
export function shortfallMilli(o: StockOption, wantedMilli: number | null | undefined): number {
  if (!o.trackQuantity || wantedMilli == null) return 0;
  let a = 0;
  try {
    a = toMilli(o.available);
  } catch {
    a = 0;
  }
  return wantedMilli - Math.max(a, 0);
}

/** on_hand − reserved as a quantity string. */
export function availableOf(onHand: string | null | undefined, reserved: string | null | undefined): string {
  return fromMilli(toMilli(onHand ?? "0") - toMilli(reserved ?? "0"));
}

/**
 * Ledger rows (oldest first) → the same rows with the balance after each, newest first,
 * which is how the stock card shows them.
 */
export function withRunningBalance<T extends { quantity: string }>(oldestFirst: T[]): (T & { balance: string })[] {
  let balance = 0;
  const out = oldestFirst.map((m) => {
    balance += toMilli(m.quantity);
    return { ...m, balance: fromMilli(balance) };
  });
  return out.reverse();
}

/** "+5", "-2.5" for ledger quantities. */
export function signedQty(quantity: string): string {
  const m = toMilli(quantity);
  return m > 0 ? `+${fromMilli(m)}` : fromMilli(m);
}

/** "Universal", "Fits Swift, Dzire", "Fits Swift, Dzire, Baleno +2". */
export function fitsLabel(isUniversal: boolean, models: string[], max = 3): string {
  if (isUniversal) return "Universal";
  if (models.length === 0) return "No models linked";
  const shown = models.slice(0, max).join(", ");
  return models.length > max ? `Fits ${shown} +${models.length - max}` : `Fits ${shown}`;
}

/** Category name → part number prefix: "Engine Oil & Fluids" → "EOF", "Filters" → "FIL". */
export function partNumberPrefix(categoryName: string | null | undefined): string {
  const words = (categoryName ?? "")
    .replace(/[^A-Za-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "PRT";
  if (words.length === 1) return words[0]!.slice(0, 3).toUpperCase();
  return words
    .slice(0, 3)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}

/** One part-number segment: initials of up to 3 words, or the first 3 characters of a single word. Empty for empty input. */
function partNumberSegment(text: string | null | undefined): string {
  return (text ?? "").trim() ? partNumberPrefix(text) : "";
}

export type PartNumberSource = { name?: string | null; brand?: string | null; make?: string | null; model?: string | null };

/**
 * Part name, brand, car make and model → part number prefix, e.g.
 * "Brake pads front", "Bosch", "Maruti Suzuki", "Swift" → "BPF-BOS-MS-SWI". Missing pieces are skipped;
 * leave make and model out for a universal part. Empty when nothing is known yet.
 */
export function partNumberPrefixFor(source: PartNumberSource): string {
  return [source.name, source.brand, source.make, source.model].map(partNumberSegment).filter(Boolean).join("-");
}

/** Next free "<PREFIX>-001" style number given the numbers already used. */
export function suggestPartNumber(prefix: string, existing: string[]): string {
  const re = new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}-(\\d+)$`, "i");
  let max = 0;
  for (const n of existing) {
    const m = re.exec(n.trim());
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `${prefix}-${String(max + 1).padStart(3, "0")}`;
}

export { toCsv } from "../../../lib/csv";

// Shared date formatting now lives in src/lib/format.ts.
export { formatAgo, formatDateTime } from "@bms-carvolf/utils/format";
