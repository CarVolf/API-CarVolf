import { describe, expect, it } from "vitest";
import { SUPPORT_REASONS, supportReasonText } from "@bms-carvolf/core/features/platform/support/grant";

/* Open Garage: the reason is picked from a list, with optional details (G2). */
describe("supportReasonText", () => {
  it("saves the picked label alone when there are no details", () => {
    expect(supportReasonText("bug", "")).toBe("Investigate a bug or error");
    expect(supportReasonText("bug", "   ")).toBe("Investigate a bug or error");
  });

  it("adds the details after the label", () => {
    expect(supportReasonText("data_fix", " Job card JC-0142 ")).toBe("Fix data the garage reported: Job card JC-0142");
  });

  it("needs details for Other: it saves them alone, and nothing without them", () => {
    expect(supportReasonText("other", "Owner asked for a walkthrough")).toBe("Owner asked for a walkthrough");
    expect(supportReasonText("other", "")).toBe("");
  });

  it("saves nothing until a reason is picked, so the dialog can't submit", () => {
    expect(supportReasonText("", "Job card JC-0142")).toBe("");
    expect(supportReasonText("not-a-reason", "")).toBe("");
  });

  it("passes the server's 5-character minimum with any listed reason on its own", () => {
    for (const r of SUPPORT_REASONS.filter((x) => x.value !== "other")) expect(supportReasonText(r.value, "").length).toBeGreaterThanOrEqual(5);
  });
});
