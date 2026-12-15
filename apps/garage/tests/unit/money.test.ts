import { describe, expect, it } from "vitest";
import { amountInWords, documentTotals, lineAmounts, numberToIndianWords, rupeesToPaise, splitTax } from "@bms-carvolf/core/lib/money";

describe("lineAmounts", () => {
  it("applies 18% GST split into CGST and SGST", () => {
    const a = lineAmounts({ quantity: 1, unitPrice: 2450_00, taxRate: 1800 });
    expect(a).toEqual({ taxableAmount: 2450_00, taxAmount: 441_00, cgst: 220_50, sgst: 220_50, igst: 0, total: 2891_00 });
  });

  it("uses IGST for inter-state supply", () => {
    const a = lineAmounts({ quantity: 1, unitPrice: 1000_00, taxRate: 1800 }, true);
    expect(a.igst).toBe(180_00);
    expect(a.cgst + a.sgst).toBe(0);
  });

  it("puts the odd paisa on SGST so halves add up", () => {
    expect(splitTax(101, false)).toEqual({ cgst: 50, sgst: 51, igst: 0 });
  });

  it("supports fractional quantities and clamps discounts", () => {
    expect(lineAmounts({ quantity: 3.5, unitPrice: 400_00, taxRate: 1800 }).taxableAmount).toBe(1400_00);
    expect(lineAmounts({ quantity: 1, unitPrice: 100_00, discount: 500_00 }).taxableAmount).toBe(0);
  });

  it("rejects negative quantities", () => {
    expect(() => lineAmounts({ quantity: -1, unitPrice: 100 })).toThrow(RangeError);
  });
});

describe("documentTotals", () => {
  it("matches the product document's estimate example", () => {
    // Labour 2,500 + 1,450, part 650, discount 200 on labour, 18% GST → ₹5,192 (product doc wireframe).
    const t = documentTotals([
      { quantity: 1, unitPrice: 2500_00, discount: 200_00, taxRate: 1800 },
      { quantity: 1, unitPrice: 1450_00, taxRate: 1800 },
      { quantity: 1, unitPrice: 650_00, taxRate: 1800 },
    ]);
    expect(t.subtotal).toBe(4600_00);
    expect(t.discount).toBe(200_00);
    expect(t.taxableAmount).toBe(4400_00);
    expect(t.taxTotal).toBe(792_00);
    expect(t.total).toBe(5192_00);
    expect(t.roundOff).toBe(0);
  });

  it("rounds the grand total to the rupee with an explicit round-off", () => {
    const t = documentTotals([{ quantity: 1, unitPrice: 99_99, taxRate: 1800 }]);
    expect(t.total % 100).toBe(0);
    expect(t.taxableAmount + t.taxTotal + t.roundOff).toBe(t.total);
  });
});

describe("amounts in words", () => {
  it("uses the Indian system", () => {
    expect(numberToIndianWords(11623)).toBe("Eleven Thousand Six Hundred Twenty Three");
    expect(numberToIndianWords(1_23_45_678)).toBe("One Crore Twenty Three Lakh Forty Five Thousand Six Hundred Seventy Eight");
    expect(numberToIndianWords(0)).toBe("Zero");
  });

  it("adds paise", () => {
    expect(amountInWords(11623_50)).toBe("Rupees Eleven Thousand Six Hundred Twenty Three and Fifty Paise Only");
    expect(amountInWords(5192_00)).toBe("Rupees Five Thousand One Hundred Ninety Two Only");
  });

  it("parses rupee strings", () => {
    expect(rupeesToPaise("₹1,23,456.50")).toBe(1_23_456_50);
  });
});
