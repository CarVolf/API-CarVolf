import { afterEach, describe, expect, it, vi } from "vitest";
import { audienceLabel, MAX_TYPED_EMAILS, ownerEmailSchema, parseEmailList } from "@bms-carvolf/core/features/platform/owner-emails/schemas";
import { ownerMessageEmail } from "@bms-carvolf/core/server/email/templates";

const base = { subject: "What's new", heading: "What's new this month", message: "Faster job cards." };
const typed = (emails: string[]) => ({ type: "emails" as const, emails, statuses: [], planIds: [], garageIds: [] });

afterEach(() => vi.unstubAllEnvs());

describe("typed email addresses", () => {
  it("splits a pasted list, lower-cases it, drops repeats and flags the rest", () => {
    expect(parseEmailList("Ravi@Example.in, ravi@example.in;\nmeena@shreeauto.in  not-an-email <a@b.co>")).toEqual({
      valid: ["ravi@example.in", "meena@shreeauto.in", "a@b.co"],
      invalid: ["not-an-email"],
    });
  });

  it("needs at least one address and no more than the limit", () => {
    expect(ownerEmailSchema.safeParse({ kind: "update", audience: typed(["ravi@example.in"]), ...base }).success).toBe(true);
    expect(ownerEmailSchema.safeParse({ kind: "update", audience: typed([]), ...base }).error?.issues[0]?.path).toEqual(["audience", "emails"]);
    const many = Array.from({ length: MAX_TYPED_EMAILS + 1 }, (_, i) => `p${i}@example.in`);
    expect(ownerEmailSchema.safeParse({ kind: "update", audience: typed(many), ...base }).success).toBe(false);
    expect(ownerEmailSchema.safeParse({ kind: "update", audience: typed(["nope"]), ...base }).success).toBe(false);
  });

  it("keeps offers and reset links for garages", () => {
    expect(ownerEmailSchema.safeParse({ kind: "offer", audience: typed(["ravi@example.in"]), ...base }).success).toBe(false);
    expect(ownerEmailSchema.safeParse({ kind: "password_reset", audience: typed(["ravi@example.in"]) }).success).toBe(false);
  });

  it("greets a typed address without a name or garage", () => {
    // The CarVolf brand reads the app's env; these are placeholders, nothing connects.
    vi.stubEnv("DATABASE_URL", "postgres://localhost:5432/unused");
    vi.stubEnv("BETTER_AUTH_SECRET", "unit-test-secret-unit-test-secret-1234");
    vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3000");
    const m = ownerMessageEmail({ kind: "update", name: null, garageName: null, ...base });
    expect(m.html).toContain("Hello,");
    expect(m.html).toContain("Sent to you by CarVolf.");
    expect(m.html).not.toContain("Garage Admins of");
  });

  it("labels the Sent list by who it went to", () => {
    expect(audienceLabel(typed(["ravi@example.in"]))).toBe("ravi@example.in");
    expect(audienceLabel(typed(["a@b.co", "c@d.co"]))).toBe("2 addresses");
    expect(audienceLabel({ type: "garages", garageIds: ["x"] })).toBe("1 garage");
  });
});
