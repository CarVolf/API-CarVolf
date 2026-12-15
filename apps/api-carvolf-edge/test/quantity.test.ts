import { describe, expect, it } from "vitest";
import { quantityCodec } from "../src/db/pg-shim";

// D1 stores numeric(14, 3) quantities as integer thousandths: exact, unlike SQLite NUMERIC (REAL).
describe("quantity codec", () => {
  it.each([
    ["1.500", 1500, "1.5"],
    ["2", 2000, "2"],
    ["0.001", 1, "0.001"],
    ["-3.25", -3250, "-3.25"],
    ["0", 0, "0"],
  ])("%s ↔ %d", (input, milli, back) => {
    expect(quantityCodec.toMilli(input)).toBe(milli);
    expect(quantityCodec.fromMilli(milli)).toBe(back);
  });

  it("rejects more than 3 decimals", () => {
    expect(() => quantityCodec.toMilli("1.2345")).toThrow(RangeError);
  });
});
