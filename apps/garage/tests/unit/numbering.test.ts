import { describe, expect, it } from "vitest";
import { defaultGarageCode, financialYear, formatDocumentNumber, GARAGE_CODE_PATTERN, parsePrefixes, registrationKey, sequencePeriod } from "@bms-carvolf/core/lib/numbering";

describe("financialYear", () => {
  it("runs April to March", () => {
    expect(financialYear(new Date(2027, 2, 31))).toBe("2026-27");
    expect(financialYear(new Date(2027, 3, 1))).toBe("2027-28");
    expect(financialYear(new Date(2099, 11, 1))).toBe("2099-00");
  });
});

describe("document numbers", () => {
  const opts = { garageCode: "CVG001", period: "2026-27" };
  it("formats each series", () => {
    expect(formatDocumentNumber("job", 142, opts)).toBe("CVG001_0142");
    expect(formatDocumentNumber("invoice", 418, opts)).toBe("INV-0418");
    expect(formatDocumentNumber("receipt", 7, opts)).toBe("RCT-0007");
    expect(formatDocumentNumber("payment_memo", 3, opts)).toBe("PM-0003");
    expect(formatDocumentNumber("estimate", 12, opts)).toBe("EST-0012");
    expect(formatDocumentNumber("work_order", 214, opts)).toBe("JC-0214");
    expect(formatDocumentNumber("customer", 86, opts)).toBe("CU-0086");
    // Super Admin can change a prefix per garage.
    expect(formatDocumentNumber("invoice", 5, { ...opts, prefixes: { invoice: "TAX" } })).toBe("TAX-0005");
    expect(formatDocumentNumber("job", 12345, opts)).toBe("CVG001_12345");
  });

  it("keeps GST invoice numbers within 16 characters", () => {
    expect(formatDocumentNumber("invoice", 9999, opts).length).toBeLessThanOrEqual(16);
  });

  it("uses one running counter per series", () => {
    const d = new Date(2026, 10, 13);
    // One running count per garage for every series.
    expect(sequencePeriod("invoice", d)).toBe("");
    expect(sequencePeriod("gate_pass", d)).toBe("");
    expect(sequencePeriod("job", d)).toBe("");
  });
});

describe("number prefixes", () => {
  it("merges stored prefixes over the defaults and ignores bad values", () => {
    expect(parsePrefixes(null).invoice).toBe("INV");
    expect(parsePrefixes({ prefixes: { invoice: "TAX", estimate: "bad prefix!", customer: 7 } })).toMatchObject({ invoice: "TAX", estimate: "EST", customer: "CU" });
  });
});

describe("garage codes and registrations", () => {
  it("defaults to CVG + 3 digits and validates custom codes", () => {
    expect(defaultGarageCode(1)).toBe("CVG001");
    expect(GARAGE_CODE_PATTERN.test("AUTOCARE-JP")).toBe(true);
    expect(GARAGE_CODE_PATTERN.test("ab")).toBe(false);
  });

  it("normalises registration numbers", () => {
    expect(registrationKey("rj-14 cb 7781")).toBe("RJ14CB7781");
    expect(registrationKey("22 BH 1234 AA")).toBe("22BH1234AA");
  });
});
