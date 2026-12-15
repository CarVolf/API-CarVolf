import { describe, expect, it } from "vitest";
import { approveSchema, fieldDef, parseChangeStatus, rejectSchema, sameValue, validateRequestedValue } from "@bms-carvolf/core/features/platform/approvals/schemas";
import { currentMatchesFiled } from "@bms-carvolf/core/features/platform/approvals/service";

const STATE = "0190a3b4-0000-7000-8000-000000000001";
const CITY = "0190a3b4-0000-7000-8000-000000000002";
const PLAN = "0190a3b4-0000-7000-8000-000000000003";

describe("change request fields", () => {
  it("knows the fields garages file and labels them", () => {
    expect(fieldDef("branch", "gstin")).toMatchObject({ label: "Branch GSTIN", kind: "gstin" });
    expect(fieldDef("garage", "name")).toMatchObject({ label: "Garage Name", kind: "text" });
    expect(fieldDef("subscription", "plan")).toMatchObject({ label: "Plan", kind: "plan" });
    expect(fieldDef("garage", "pan")).toBeNull();
  });

  it("re-validates GSTINs with the checksum and allows removal", () => {
    expect(validateRequestedValue("branch", "gstin", "27aapfu0939f1zv")).toEqual({ ok: true, value: "27AAPFU0939F1ZV" });
    expect(validateRequestedValue("garage", "gstin", null)).toEqual({ ok: true, value: null });
    const bad = validateRequestedValue("branch", "gstin", "27AAPFU0939F1ZA");
    expect(bad.ok).toBe(false);
    expect(validateRequestedValue("branch", "gstin", 42).ok).toBe(false);
  });

  it("re-validates names, addresses and plan requests", () => {
    expect(validateRequestedValue("garage", "name", "  Sharma Motors ")).toEqual({ ok: true, value: "Sharma Motors" });
    expect(validateRequestedValue("garage", "name", " ").ok).toBe(false);
    expect(
      validateRequestedValue("branch", "address", { addressLine1: "Plot 14, Tonk Road", addressLine2: "", stateId: STATE, cityId: CITY, pincode: "302018" }),
    ).toEqual({ ok: true, value: { addressLine1: "Plot 14, Tonk Road", addressLine2: null, stateId: STATE, cityId: CITY, pincode: "302018" } });
    expect(validateRequestedValue("branch", "address", { addressLine1: "x", addressLine2: null, stateId: STATE, cityId: CITY, pincode: "02018" }).ok).toBe(false);
    expect(validateRequestedValue("subscription", "plan", { planId: PLAN, planName: "Business", cycle: "yearly" })).toEqual({ ok: true, value: { planId: PLAN, cycle: "yearly" } });
    expect(validateRequestedValue("subscription", "plan", PLAN)).toEqual({ ok: true, value: { planId: PLAN, cycle: null } });
    expect(validateRequestedValue("subscription", "plan", { planId: "nope" }).ok).toBe(false);
    expect(validateRequestedValue("garage", "pan", "AAPFU0939F").ok).toBe(false);
  });

  it("compares stored values the way the garage side files them", () => {
    expect(sameValue(null, undefined)).toBe(true);
    expect(sameValue("", null)).toBe(true);
    expect(sameValue({ a: 1, b: null }, { b: null, a: 1 })).toBe(true);
    expect(sameValue("27AAPFU0939F1ZV", "27AAPFU0939F1ZV")).toBe(true);
    expect(sameValue("27AAPFU0939F1ZV", null)).toBe(false);
  });

  it("treats a plan request as stale only when the plan itself changed", () => {
    expect(currentMatchesFiled("subscription", "plan", { planId: PLAN, cycle: "monthly" }, { planId: PLAN, planName: "Business", cycle: "monthly" })).toBe(true);
    expect(currentMatchesFiled("subscription", "plan", { planId: STATE, cycle: "monthly" }, { planId: PLAN, cycle: "monthly" })).toBe(false);
    expect(currentMatchesFiled("branch", "gstin", "27AAPFU0939F1ZV", null)).toBe(false);
  });
});

describe("review input", () => {
  it("requires a note to reject but not to approve", () => {
    expect(rejectSchema.safeParse({ note: "  " }).success).toBe(false);
    expect(rejectSchema.safeParse({ note: "GSTIN belongs to another firm" }).success).toBe(true);
    expect(approveSchema.parse({ note: "" })).toEqual({ note: undefined, acknowledgeStale: false });
  });

  it("falls back to pending for unknown status chips", () => {
    expect(parseChangeStatus("rejected")).toBe("rejected");
    expect(parseChangeStatus(["approved"])).toBe("pending");
    expect(parseChangeStatus("open")).toBe("pending");
  });
});
