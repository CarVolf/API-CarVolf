import { afterEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "@/proxy";

/*
 * Each app recognises only its own session cookie (packages/authorization/src/session-policy.ts).
 * The proxy is a convenience redirect, not the security check (session.ts is), but a wrong cookie
 * name here would send every signed-in person back to /login.
 */
const original = process.env.APP_SURFACE;
afterEach(() => {
  if (original === undefined) delete process.env.APP_SURFACE;
  else process.env.APP_SURFACE = original;
});

function visit(surface: "garage" | "console", path: string, cookie?: string) {
  process.env.APP_SURFACE = surface;
  const headers = cookie ? { cookie: `${cookie}=signed-value` } : undefined;
  const res = proxy(new NextRequest(new URL(path, "https://app.example.test"), { headers }));
  const to = res.headers.get("location");
  return to ? new URL(to).pathname : "pass";
}

describe("session cookie per app", () => {
  it("lets each app's own session cookie through", () => {
    expect(visit("garage", "/overview", "cvbms-garage.session_token")).toBe("pass");
    expect(visit("garage", "/overview", "__Secure-cvbms-garage.session_token")).toBe("pass");
    expect(visit("console", "/admin", "__Secure-cvbms-console.session_token")).toBe("pass");
  });

  it("sends the other app's cookie, the old shared cookie and no cookie to sign-in", () => {
    expect(visit("garage", "/overview", "__Secure-cvbms-console.session_token")).toBe("/login");
    expect(visit("console", "/admin", "__Secure-cvbms-garage.session_token")).toBe("/login");
    expect(visit("garage", "/overview", "__Secure-better-auth.session_token")).toBe("/login");
    expect(visit("console", "/admin")).toBe("/login");
  });

  it("sends to plain /login without the page asked for: every sign-in starts on Overview", () => {
    for (const [surface, path] of [["garage", "/inventory/parts?q=pads"], ["console", "/admin/garages?q=pune"]] as const) {
      process.env.APP_SURFACE = surface;
      const res = proxy(new NextRequest(new URL(path, "https://app.example.test")));
      expect(res.headers.get("location")).toBe("https://app.example.test/login");
    }
  });
});
