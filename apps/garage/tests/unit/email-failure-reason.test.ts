import { afterEach, describe, expect, it, vi } from "vitest";
import { NOT_SET_UP, sendEmail, sendEmailBatch, sendFailureReason } from "@bms-carvolf/core/server/email/send";

/* Why an email didn't go, in words a Super Admin can act on. fetch is mocked: nothing is sent. */

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const FROM = "CarVolf <no-reply@carvolf.com>";
const msg = (to = "ravi@example.in") => ({ subject: "S", html: "h", text: "h", to, tag: "t" });
const refuse = (status: number, message: string) => vi.fn(async () => new Response(JSON.stringify({ message }), { status }));

describe("email failure reasons", () => {
  it("names the cause from the email service's answer", () => {
    expect(sendFailureReason(403, "The carvolf.com domain is not verified.", FROM)).toMatch(/sender domain carvolf\.com isn't verified.*Resend → Domains/);
    expect(sendFailureReason(401, "API key is invalid", FROM)).toMatch(/didn't accept the API key.*RESEND_API_KEY.*\(API key is invalid\)/);
    expect(sendFailureReason(422, "Invalid `from` field.", FROM)).toMatch(/^EMAIL_FROM isn't a sender address/);
    expect(sendFailureReason(429, "Too many requests", FROM)).toMatch(/Try again in a minute/);
    expect(sendFailureReason(500, "", FROM)).toBe("The email service refused the message (500).");
  });

  it("gives the reason for one email", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("EMAIL_FROM", FROM);
    vi.stubGlobal("fetch", refuse(403, "The carvolf.com domain is not verified."));
    const r = await sendEmail(msg());
    expect(r.sent).toBe(false);
    expect(!r.sent && r.reason).toMatch(/carvolf\.com isn't verified/);
  });

  it("gives the first reason for a batch", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("EMAIL_FROM", FROM);
    vi.stubGlobal("fetch", refuse(401, "API key is invalid"));
    const r = await sendEmailBatch([msg(), msg("meena@example.in")]);
    expect(r).toMatchObject({ sent: 0, failed: 2 });
    expect(r.reason).toMatch(/RESEND_API_KEY/);
  });

  it("says email isn't set up in production without the settings", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("RESEND_API_KEY", "");
    vi.stubEnv("EMAIL_FROM", "");
    const r = await sendEmailBatch([msg()]);
    expect(r).toEqual({ sent: 0, failed: 1, reason: NOT_SET_UP });
  });
});
