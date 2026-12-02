import { describe, expect, it } from "vitest";
import { ipPrefix, shortUserAgent } from "../src/security-event";

describe("ipPrefix keeps the network, not the address", () => {
  it("cuts IPv4 to /24", () => {
    expect(ipPrefix("203.0.113.57")).toBe("203.0.113.0/24");
    expect(ipPrefix("::ffff:203.0.113.57")).toBe("203.0.113.0/24");
  });

  it("cuts IPv6 to /48", () => {
    expect(ipPrefix("2001:db8:abcd:12::1")).toBe("2001:db8:abcd::/48");
    expect(ipPrefix("2001:0db8:0001:0000:0000:0000:0000:0001")).toBe("2001:db8:1::/48");
  });

  it("stores nothing for missing or malformed values", () => {
    for (const bad of [null, undefined, "", "unknown", "999.1.1.1", "1.2.3", "2001:db8:::1:2:3:4:5:6:7", "<script>"]) expect(ipPrefix(bad)).toBeNull();
  });
});

describe("shortUserAgent", () => {
  it("trims and caps the browser string", () => {
    expect(shortUserAgent("  Mozilla/5.0  ")).toBe("Mozilla/5.0");
    expect(shortUserAgent("x".repeat(500))).toHaveLength(160);
    expect(shortUserAgent("")).toBeNull();
  });
});
