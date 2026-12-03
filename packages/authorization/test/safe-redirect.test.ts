import { describe, expect, it } from "vitest";
import { safeRedirectPath } from "@bms-carvolf/authorization/safe-redirect";

const origin = "https://garage.carvolf.com";

describe("safe redirect after sign-in", () => {
  it("keeps paths on this site, with their query and hash", () => {
    expect(safeRedirectPath("/invoices", origin)).toBe("/invoices");
    expect(safeRedirectPath("/job-sheets/abc?tab=parts#lines", origin)).toBe("/job-sheets/abc?tab=parts#lines");
    expect(safeRedirectPath("/admin/garages", "https://volfconsole.carvolf.com")).toBe("/admin/garages");
  });

  it("falls back to / when there is nothing to follow", () => {
    expect(safeRedirectPath(null, origin)).toBe("/");
    expect(safeRedirectPath(undefined, origin)).toBe("/");
    expect(safeRedirectPath("", origin)).toBe("/");
  });

  it("refuses every way of naming another site", () => {
    const attacks = [
      "https://evil.com",
      "//evil.com",
      "/\\evil.com",
      "\\\\evil.com",
      // Tabs and newlines are dropped by the URL parser: these become //evil.com.
      "/\t/evil.com",
      "/\n/evil.com",
      "/\r/evil.com",
      "/%2F/evil.com/../../",
      "javascript:alert(1)",
      "evil.com",
      " /evil",
    ];
    for (const value of attacks) {
      const result = safeRedirectPath(value, origin);
      expect(new URL(result, origin).origin, value).toBe(origin);
      expect(result.startsWith("//"), value).toBe(false);
    }
    expect(safeRedirectPath("/\t/evil.com", origin)).toBe("/");
    expect(safeRedirectPath("https://evil.com", origin)).toBe("/");
  });
});
