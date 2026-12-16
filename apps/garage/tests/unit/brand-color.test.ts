import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  BRAND_COLOR_NEEDS_ACTIVE,
  brandColorAllowed,
  brandColorInputSchema,
  brandColorRefusal,
  brandColorSchema,
  effectiveBrandColor,
} from "@bms-carvolf/core/features/garage-profile/brand-color";
import { CORE_ROOT, ROOT, relPath, sourceFiles } from "../guardrails/files";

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
  it("refuses a colour without an active subscription but always allows going back to the default", () => {
    expect(brandColorRefusal("#E11D48", true)).toBeNull();
    expect(brandColorRefusal("#E11D48", false)).toBe(BRAND_COLOR_NEEDS_ACTIVE);
    expect(brandColorRefusal(null, false)).toBeNull();
    expect(brandColorRefusal(null, true)).toBeNull();
  });
});

/*
 * Only a CarVolf Super Admin sets a garage's brand colour, from the console (rbac-permission-matrix §3).
 * The garage's own profile page and actions must not offer it, and no other code may write the column.
 */
describe("brand colour is set from the Super Admin console only", () => {
  const PLATFORM_ACTION = path.join(CORE_ROOT, "src/features/platform/garages/brand-color-actions.ts");
  const read = (file: string) => readFileSync(file, "utf8");

  it("is written by the platform action alone", () => {
    const writers = sourceFiles()
      .filter((f) => /\.set\(\s*\{[^}]*\bbrandColor\b/.test(read(f)))
      .map(relPath);
    expect(writers).toEqual([relPath(PLATFORM_ACTION)]);
  });

  it("asks for a Super Admin in that action", () => {
    expect(read(PLATFORM_ACTION)).toMatch(/assertPlatform\("garages", \{ superAdmin: true \}\)/);
  });

  it("is gone from the garage's own profile page and actions", () => {
    expect(read(path.join(CORE_ROOT, "src/features/garage-profile/actions.ts"))).not.toMatch(/brandColor|BrandColor/);
    expect(read(path.join(ROOT, "src/app/(garage)/garage/page.tsx"))).not.toMatch(/BrandColor|brandColor/);
  });

  it("shows the control on the console garage page to Super Admins only", () => {
    const page = read(path.join(ROOT, "src/app/admin/garages/[id]/page.tsx"));
    expect(page).toMatch(/ctx\.platform\.role === "super_admin" && <BrandColorForm\b/);
  });
});
