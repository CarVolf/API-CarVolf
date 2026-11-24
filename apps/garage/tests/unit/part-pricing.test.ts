import { describe, expect, it } from "vitest";
import { suggestedSellingPrice } from "@/features/inventory/parts/schemas";

describe("selling price suggestion", () => {
  it("adds 25% to the purchase price, rounded to the paisa", () => {
    expect(suggestedSellingPrice("1000")).toBe("1250");
    expect(suggestedSellingPrice("1,200")).toBe("1500");
    expect(suggestedSellingPrice("799.50")).toBe("999.38"); // 999.375 → 999.38
    expect(suggestedSellingPrice("0.01")).toBe("0.01");
  });

  it("suggests nothing until the purchase price is an amount", () => {
    expect(suggestedSellingPrice("")).toBeNull();
    expect(suggestedSellingPrice("0")).toBeNull();
    expect(suggestedSellingPrice("12.345")).toBeNull();
    expect(suggestedSellingPrice("abc")).toBeNull();
  });
});
