import { describe, expect, it, vi } from "vitest";

vi.mock("@bms-carvolf/core/server/db", () => ({ db: {} }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

const { clientIpFrom, ipAddressHeaders, tooManyMessage, tooManyResponse } = await import("@bms-carvolf/core/server/rate-limit");

describe("rate limit helpers", () => {
  it("reads the client IP only from trusted single-value headers", () => {
    const h = (o: Record<string, string>) => new Headers(o);
    expect(clientIpFrom(h({ "x-forwarded-for": "203.0.113.9" }), ["x-forwarded-for"], "production")).toBe("203.0.113.9");
    expect(clientIpFrom(h({ "x-forwarded-for": "198.51.100.1, 203.0.113.9" }), ["x-forwarded-for"], "production")).toBeNull();
    expect(clientIpFrom(h({ "x-forwarded-for": "not-an-ip" }), ["x-forwarded-for"], "production")).toBeNull();
    expect(clientIpFrom(h({ "x-real-ip": "::ffff:192.0.2.4" }), ["x-real-ip"], "production")).toBe("192.0.2.4");
    expect(clientIpFrom(h({}), ["x-forwarded-for"], "development")).toBe("127.0.0.1");
    expect(clientIpFrom(h({ "x-forwarded-for": "203.0.113.9" }), ["x-real-ip"], "production")).toBeNull();
  });

  it("picks Vercel's headers, or the configured ones", () => {
    expect(ipAddressHeaders({ VERCEL: "1" })).toEqual(["x-real-ip", "x-forwarded-for"]);
    expect(ipAddressHeaders({})).toEqual(["x-forwarded-for"]);
    expect(ipAddressHeaders({ TRUSTED_IP_HEADERS: "CF-Connecting-IP, x-real-ip" })).toEqual(["cf-connecting-ip", "x-real-ip"]);
  });

  it("words the wait plainly and returns 429 with Retry-After", async () => {
    expect(tooManyMessage(1)).toBe("Too many attempts. Try again in 1 second.");
    expect(tooManyMessage(45)).toBe("Too many attempts. Try again in 45 seconds.");
    expect(tooManyMessage(61, "exports")).toBe("Too many exports. Try again in 2 minutes.");
    const res = tooManyResponse({ allowed: false, retryAfter: 90 }, "exports");
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("90");
    expect(await res.text()).toBe("Too many exports. Try again in 2 minutes.");
  });
});
