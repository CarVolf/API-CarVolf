import { describe, expect, it } from "vitest";
import { lineStockOf } from "@bms-carvolf/core/features/job-sheets/line-stock";

const line = (availability: "reserved" | "issued" | "pending" | null, quantity = "2", reservedQuantity = "2", partId: string | null = "p1") => ({ partId, availability, quantity, reservedQuantity });

describe("lineStockOf", () => {
  it("is In Stock when the full quantity is held or fitted", () => {
    expect(lineStockOf(line("reserved"))).toBe("in_stock");
    expect(lineStockOf(line("issued", "2", "0"))).toBe("in_stock");
  });
  it("is Out of Stock while part of the quantity is pending", () => {
    expect(lineStockOf(line("pending", "3.5", "1"))).toBe("out_of_stock");
    expect(lineStockOf(line("pending", "1", "0"))).toBe("out_of_stock");
  });
  it("has no tag for outside parts or released lines", () => {
    expect(lineStockOf(line("reserved", "1", "1", null))).toBeNull();
    expect(lineStockOf(line(null))).toBeNull();
  });
});
