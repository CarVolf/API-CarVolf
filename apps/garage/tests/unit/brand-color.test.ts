import { describe, expect, it } from "vitest";
import { brandColorAllowed, brandColorInputSchema, brandColorSchema, effectiveBrandColor } from "@bms-carvolf/core/features/garage-profile/brand-color";

describe("brand colour format", () => {
  it("accepts # and six hex digits, trimmed and stored uppercase", () => {
    expect(brandColorSchema.parse("#e11d48")).toBe("#E11D48");
    expect(brandColorSchema.parse("  #1C70D4 ")).toBe("#1C70D4");
    expect(brandColorSchema.parse("#000000")).toBe("#000000");
  });
  it.each(["E11D48", "#E11D4", "#E11D488", "#FFF", "#GGGGGG", "#E11D48;", "rgb(225,29,72)", "", "#e11d48\n#000000"])("rejects %j", (v) => {
    expect(brandColorSchema.safeParse(v).success).toBe(false);
  });
  it("lets the form send null to go back to the default", () => {
    expect(brandColorInputSchema.parse({ brandColor: null })).toEqual({ brandColor: null });
    expect(brandColorInputSchema.safeParse({}).success).toBe(false);
  });
});

describe("brand colour subscription gate", () => {
  it("is allowed only on an active subscription", () => {
    expect(brandColorAllowed("active")).toBe(true);
    for (const s of ["trialing", "past_due", "cancelled", "expired", null, undefined]) expect(brandColorAllowed(s)).toBe(false);
  });
  it("gives the saved colour only while active, so a lapse turns it off without clearing it", () => {
    expect(effectiveBrandColor("#e11d48", "active")).toBe("#E11D48");
    for (const s of ["trialing", "past_due", "cancelled", "expired", null]) expect(effectiveBrandColor("#E11D48", s)).toBeNull();
    expect(effectiveBrandColor(null, "active")).toBeNull();
    expect(effectiveBrandColor("not-a-colour", "active")).toBeNull();
  });
});
