import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { proxy, webOrigin } from "@/proxy";

const WEB = "https://garage.example.test";

function call(path: string, opts: { surface: string; cookie?: string }) {
  const prev = { surface: process.env.APP_SURFACE, url: process.env.BETTER_AUTH_URL };
  process.env.APP_SURFACE = opts.surface;
  process.env.BETTER_AUTH_URL = WEB;
  try {
    const headers = new Headers(opts.cookie ? { cookie: opts.cookie } : {});
    return proxy(new NextRequest(`https://api.example.test${path}`, { headers }));
  } finally {
    process.env.APP_SURFACE = prev.surface;
    process.env.BETTER_AUTH_URL = prev.url;
  }
}

describe("api proxy (the checks the garage proxy made for cookie endpoints)", () => {
  it("sends a visitor with no session cookie to the web app's sign-in page, not this host's", async () => {
    const res = await call("/api/notifications", { surface: "garage" });
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(`${WEB}/login`);
  });

  it("lets a request with the garage session cookie through", async () => {
    const res = await call("/api/notifications", { surface: "garage", cookie: "__Secure-cvbms-garage.session_token=abc" });
    expect(res.headers.get("x-middleware-next")).toBe("1");
  });

  it("keeps the console's rule: garage endpoints only in support mode, redirected to the console home", async () => {
    const res = await call("/api/notifications", { surface: "console", cookie: "__Secure-cvbms-console.session_token=abc" });
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(`${WEB}/admin`);
  });

  it("falls back to the request origin when BETTER_AUTH_URL is missing or malformed", () => {
    const req = new NextRequest("http://localhost:6003/api/notifications");
    expect(webOrigin(req, undefined)).toBe("http://localhost:6003");
    expect(webOrigin(req, "not a url")).toBe("http://localhost:6003");
    expect(webOrigin(req, "https://garage.example.test/some/path")).toBe(WEB);
  });
});
