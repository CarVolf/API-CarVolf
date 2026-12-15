import { describe, expect, it } from "vitest";
import { formatQty, fromMilli, isPositiveQty, toMilli } from "@bms-carvolf/core/lib/quantity";

describe("quantities", () => {
  it("parses decimals exactly", () => {
    expect(toMilli("3.5")).toBe(3500);
    expect(toMilli("0.001")).toBe(1);
    expect(toMilli("-2")).toBe(-2000);
    expect(toMilli(0.1 + 0.2 === 0.3 ? "1" : "0.3")).toBe(300);
  });

  it("rejects more than 3 decimals or junk", () => {
    expect(() => toMilli("1.2345")).toThrow(RangeError);
    expect(() => toMilli("abc")).toThrow(RangeError);
  });

  it("round-trips and formats", () => {
    expect(fromMilli(3500)).toBe("3.5");
    expect(fromMilli(2000)).toBe("2");
    expect(fromMilli(-1250)).toBe("-1.25");
    expect(formatQty("3.500", "litre")).toBe("3.5 litres");
    expect(formatQty("1", "nos")).toBe("1 piece");
    expect(formatQty("4", "nos")).toBe("4 pieces");
    expect(isPositiveQty("0")).toBe(false);
    expect(isPositiveQty("0.5")).toBe(true);
  });
});
