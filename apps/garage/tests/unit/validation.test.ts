import { describe, expect, it } from "vitest";
import {
  formatMobile,
  indianPhone,
  formatRegistration,
  gstin,
  gstinChecksumValid,
  indianMobile,
  isValidRegistration,
  optionalEmail,
  optionalPincode,
  pan,
} from "@bms-carvolf/core/lib/validation";

describe("indianMobile", () => {
  it("normalises common formats to E.164", () => {
    for (const input of ["9829012345", "+91 98290 12345", "098290-12345", "919829012345"]) {
      expect(indianMobile.parse(input)).toBe("+919829012345");
    }
  });

  it("rejects numbers that aren't Indian mobiles", () => {
    expect(indianMobile.safeParse("1234567890").success).toBe(false);
    expect(indianMobile.safeParse("98290").success).toBe(false);
  });

  it("formats for display", () => {
    expect(formatMobile("+919829012345")).toBe("98290 12345");
    expect(formatMobile("+911412345678")).toBe("01412345678");
  });
});

describe("GSTIN", () => {
  it("accepts a GSTIN with a correct checksum", () => {
    expect(gstinChecksumValid("27AAPFU0939F1ZV")).toBe(true);
    expect(gstin.parse(" 27aapfu0939f1zv ")).toBe("27AAPFU0939F1ZV");
  });

  it("rejects a wrong check digit or shape", () => {
    expect(gstinChecksumValid("27AAPFU0939F1ZA")).toBe(false);
    expect(gstinChecksumValid("27AAPFU0939F1Z")).toBe(false);
  });
});

describe("other identifiers", () => {
  it("validates PAN, PIN and email", () => {
    expect(pan.parse("aapfu0939f")).toBe("AAPFU0939F");
    expect(pan.safeParse("AAPF0939F").success).toBe(false);
    expect(optionalPincode.parse("302015")).toBe("302015");
    expect(optionalPincode.safeParse("012345").success).toBe(false);
    expect(optionalPincode.parse("")).toBeUndefined();
    expect(optionalEmail.parse(" Ops@Garage.IN ")).toBe("ops@garage.in");
  });
});

describe("registration numbers", () => {
  it("accepts standard and Bharat series, any spacing", () => {
    expect(isValidRegistration("rj 14 cb 7781")).toBe(true);
    expect(isValidRegistration("22 BH 1234 AA")).toBe(true);
    expect(isValidRegistration("DL3CAB1234")).toBe(true);
    expect(isValidRegistration("HELLO")).toBe(false);
  });

  it("formats canonically", () => {
    expect(formatRegistration("rj14cb7781")).toBe("RJ-14-CB-7781");
    expect(formatRegistration("22bh1234aa")).toBe("22-BH-1234-AA");
    expect(formatRegistration("MH12 1234")).toBe("MH-12-1234");
  });
});

describe("indianPhone", () => {
  it("accepts mobiles and landlines with STD code", () => {
    expect(indianPhone.parse("98290 12345")).toBe("+919829012345");
    expect(indianPhone.parse("0141-2345678")).toBe("+911412345678");
    expect(indianPhone.parse("+91 141 234 5678")).toBe("+911412345678");
  });
  it("rejects short numbers", () => {
    expect(indianPhone.safeParse("2345678").success).toBe(false);
  });
});
