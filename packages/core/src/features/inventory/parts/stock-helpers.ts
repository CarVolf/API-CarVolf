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
