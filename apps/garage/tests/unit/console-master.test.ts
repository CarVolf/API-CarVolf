import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { counts, line, masterSearch } = await import("@bms-carvolf/core/server/api/console-master");

describe("console app master rows", () => {
  it("counts leave zeros out, and keep the first when every one is zero", () => {
    expect(counts([12, "model"], [0, "variant"], [1, "vehicle"])).toBe("12 models · 1 vehicle");
    expect(counts([0, "garage"], [0, "part"])).toBe("0 garages");
    expect(counts([1234567, "city", "cities"])).toBe("12,34,567 cities");
  });

  it("line joins what's set", () => {
    expect(line("Ferrari", null, undefined, "", false, 2024)).toBe("Ferrari · 2024");
    expect(line(null, "")).toBeNull();
  });

  it("the search body takes only its own kinds, and caps the page size", () => {
    const schema = masterSearch(["makes", "models"] as const);
    expect(schema.safeParse({ kind: "makes" }).data).toMatchObject({ kind: "makes", page: 1, limit: 25, withSummary: false });
    expect(schema.safeParse({ kind: "garages" }).success).toBe(false);
    expect(schema.safeParse({ kind: "makes", limit: 51 }).success).toBe(false);
  });
});
