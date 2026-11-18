import { describe, expect, it } from "vitest";
import { defaultGarageCode, financialYear, formatDocumentNumber, GARAGE_CODE_PATTERN, registrationKey, sequencePeriod } from "@/lib/numbering";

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
    expect(formatDocumentNumber("invoice", 418, opts)).toBe("INV/2026-27/0418");
    expect(formatDocumentNumber("work_order", 214, { ...opts, period: "2026" })).toBe("WO-2026-0214");
    expect(formatDocumentNumber("job", 12345, opts)).toBe("CVG001_12345");
  });

  it("keeps GST invoice numbers within 16 characters", () => {
    expect(formatDocumentNumber("invoice", 9999, opts).length).toBeLessThanOrEqual(16);
  });

  it("picks the right counter period", () => {
    const d = new Date(2026, 10, 13);
    expect(sequencePeriod("invoice", d)).toBe("2026-27");
    expect(sequencePeriod("gate_pass", d)).toBe("2026");
    expect(sequencePeriod("job", d)).toBe("");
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
