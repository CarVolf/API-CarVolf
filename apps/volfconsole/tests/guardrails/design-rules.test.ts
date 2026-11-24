import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";

/* Ghost-UI design rules (docs/design/design-system.md): no pill shapes, 1px strokes. */
describe("design rules", () => {
  it("has no pill shapes or thick strokes in src", () => {
    let output = "";
    try {
      output = execFileSync("node", ["scripts/check-design-rules.mjs"], { encoding: "utf8", stdio: "pipe" });
    } catch (e) {
      const err = e as { stderr?: string; stdout?: string };
      output = `${err.stdout ?? ""}${err.stderr ?? ""}`;
    }
    expect(output).toContain("Design rules OK");
  });
});
