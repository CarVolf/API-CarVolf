import { beforeAll, describe, expect, it } from "vitest";
import { billStateOf, gatePassSchema, idLast4 } from "@bms-carvolf/core/features/delivery/schemas";
import { gateScanPath, hashOtp, newOtp, newScanToken, otpMatches } from "@bms-carvolf/core/features/delivery/otp";

describe("gate pass form", () => {
  const base = { receiverName: "Ravi Sharma", receiverPhone: "98290 12345", relation: "owner", idProofType: "aadhaar", idProofLast4: "4821", odometerOut: "45,230" };

  it("normalises phone, ID and odometer", () => {
    const r = gatePassSchema.parse(base);
    expect(r).toMatchObject({ receiverPhone: "+919829012345", idProofLast4: "4821", odometerOut: 45230 });
    expect(idLast4.parse(" ab 1c ")).toBe("AB1C");
  });

  it("refuses a full Aadhaar or PAN instead of trimming it", () => {
    expect(gatePassSchema.safeParse({ ...base, idProofLast4: "1234 5678 9012" }).success).toBe(false);
    expect(gatePassSchema.safeParse({ ...base, idProofLast4: "ABCDE1234F" }).success).toBe(false);
    expect(gatePassSchema.safeParse({ ...base, idProofLast4: "12-4" }).success).toBe(false);
  });
});

describe("bill state", () => {
  it("maps invoices to the delivery bill tag", () => {
    expect(billStateOf(null)).toBe("not_issued");
    expect(billStateOf({ status: "draft", paymentStatus: "unpaid", payLater: false })).toBe("not_issued");
    expect(billStateOf({ status: "issued", paymentStatus: "paid", payLater: true })).toBe("paid");
    expect(billStateOf({ status: "issued", paymentStatus: "partial", payLater: true })).toBe("pay_later");
    expect(billStateOf({ status: "issued", paymentStatus: "partial", payLater: false })).toBe("partial");
    expect(billStateOf({ status: "issued", paymentStatus: "unpaid", payLater: false })).toBe("unpaid");
  });
});

describe("gate pass secrets", () => {
  beforeAll(() => {
    process.env.BETTER_AUTH_SECRET ??= "unit-test-secret-unit-test-secret-0123";
  });

  it("generates 6-digit OTPs and 32-byte scan tokens", () => {
    for (let i = 0; i < 50; i++) expect(newOtp()).toMatch(/^\d{6}$/);
    expect(newScanToken()).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(newScanToken()).not.toBe(newScanToken());
  });

  it("hashes the OTP per pass and compares it", () => {
    const h = hashOtp("pass-a", "123456");
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(h).not.toContain("123456");
    expect(otpMatches("pass-a", "123456", h)).toBe(true);
    expect(otpMatches("pass-a", "123457", h)).toBe(false);
    expect(otpMatches("pass-b", "123456", h)).toBe(false);
    expect(otpMatches("pass-a", "12345", h)).toBe(false);
  });

  it("builds the gate URL the QR encodes", () => {
    expect(gateScanPath("a_b-c")).toBe("/delivery/gate?token=a_b-c");
  });
});
