import { describe, expect, it } from "vitest";
import { temporaryPassword } from "@bms-carvolf/core/lib/temporary-password";

describe("temporaryPassword", () => {
  it("reads as three groups of four with no look-alike characters, and mixes case and digits", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const p = temporaryPassword();
      expect(p).toMatch(/^[a-zA-Z2-9]{4}-[a-zA-Z2-9]{4}-[a-zA-Z2-9]{4}$/);
      expect(p).not.toMatch(/[01oOlI]/);
      expect(p).toMatch(/[a-z]/);
      expect(p).toMatch(/[A-Z]/);
      expect(p).toMatch(/[2-9]/);
      seen.add(p);
    }
    expect(seen.size).toBe(200);
  });
});
