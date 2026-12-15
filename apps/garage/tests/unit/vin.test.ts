import { describe, expect, it } from "vitest";
import { decodeVin } from "@bms-carvolf/core/lib/vin";

describe("decodeVin", () => {
  const now = new Date("2026-11-20");
  it("reads the maker and model year", () => {
    expect(decodeVin("MA3EWDE1XS0123456", now)).toEqual({ make: "Maruti Suzuki", year: 2025 });
    expect(decodeVin("mal c381 cl n m123456", now)).toEqual({ make: "Hyundai", year: 2022 });
    expect(decodeVin("MAT612345J1234567", now)).toEqual({ make: "Tata", year: 2018 });
  });
  it("fills nothing it can't read", () => {
    expect(decodeVin("ZZZ12345", now)).toEqual({ make: null, year: null });
    expect(decodeVin("XYZ123456Y1234567", now)).toEqual({ make: null, year: null }); // 2030 is after next year
  });
});
