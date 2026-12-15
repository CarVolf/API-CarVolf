import { toMilli } from "../../lib/quantity";
import type { lineStock } from "../../config/status";

type StockLine = { partId: string | null; availability: "available" | "reserved" | "issued" | "pending" | null; quantity: string; reservedQuantity: string };

/**
 * In Stock / Out of Stock for a part line, from the line's own hold rather than live stock (live
 * available stock already has this line's reservation taken out). Outside parts and released lines
 * have no tag.
 */
export function lineStockOf(l: StockLine): keyof typeof lineStock | null {
  if (!l.partId || !l.availability) return null;
  if (l.availability === "issued" || l.availability === "reserved") return "in_stock";
  return toMilli(l.reservedQuantity) >= toMilli(l.quantity) ? "in_stock" : "out_of_stock";
}
