import { describe, expect, it } from "vitest";
import { REOPEN_REASONS } from "@bms-carvolf/core/config/checklists";
import { reopenReasonText, reopenSchema } from "@bms-carvolf/core/features/job-sheets/schemas";

describe("reopen reasons", () => {
  it("offers five reasons, the last being Other", () => {
    const keys = Object.keys(REOPEN_REASONS);
    expect(keys).toHaveLength(5);
    expect(keys.at(-1)).toBe("other");
  });

  it("writes the label for a listed reason and ignores any note", () => {
    const v = reopenSchema.parse({ reason: "issue_not_fixed", note: "ignored" });
    expect(reopenReasonText(v)).toBe("Issue not fixed");
  });

  it("needs the typed reason for Other and writes it as given", () => {
    expect(reopenSchema.safeParse({ reason: "other" }).success).toBe(false);
    expect(reopenSchema.safeParse({ reason: "other", note: "  " }).success).toBe(false);
    const v = reopenSchema.parse({ reason: "other", note: "  Wrong tyre size fitted  " });
    expect(reopenReasonText(v)).toBe("Wrong tyre size fitted");
  });

  it("refuses a missing or unknown reason", () => {
    expect(reopenSchema.safeParse({}).success).toBe(false);
    expect(reopenSchema.safeParse({ reason: "made_up" }).success).toBe(false);
  });
});
