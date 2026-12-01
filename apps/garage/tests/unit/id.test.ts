import { describe, expect, it } from "vitest";
import { uuidv7 } from "@bms-carvolf/database/id";

describe("uuidv7", () => {
  it("is a valid version-7 UUID", () => {
    expect(uuidv7()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it("sorts by creation time across milliseconds", async () => {
    const a = uuidv7();
    await new Promise((r) => setTimeout(r, 2));
    const b = uuidv7();
    expect(a < b).toBe(true);
  });

  it("is unique", () => {
    const ids = new Set(Array.from({ length: 5000 }, uuidv7));
    expect(ids.size).toBe(5000);
  });
});
