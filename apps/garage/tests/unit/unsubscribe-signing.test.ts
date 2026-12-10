import { afterEach, describe, expect, it, vi } from "vitest";

/*
 * Unsubscribe links are made by the console and checked by the garage app (G8), so their key must
 * match across deployments: LINK_SIGNING_SECRET when set, else BETTER_AUTH_SECRET (so links sent
 * before it existed keep working).
 */
const BASE = { DATABASE_URL: "postgres://x:y@localhost:5432/z", BETTER_AUTH_URL: "http://localhost:3000", NODE_ENV: "test" };
const GARAGE = "01a23507-c110-7f8c-ab8b-aed5ce3d0cec";
const saved = { ...process.env };

async function signer(env: Record<string, string>) {
  vi.resetModules();
  for (const k of ["LINK_SIGNING_SECRET", "BETTER_AUTH_SECRET"]) delete process.env[k];
  Object.assign(process.env, BASE, env);
  return import("@bms-carvolf/core/server/email/unsubscribe");
}

afterEach(() => {
  process.env = { ...saved };
});

describe("unsubscribe link signing", () => {
  it("falls back to BETTER_AUTH_SECRET, so existing links stay valid", async () => {
    const a = await signer({ BETTER_AUTH_SECRET: "a".repeat(40) });
    const link = new URL(a.unsubscribeUrl(GARAGE));
    expect(a.validUnsubscribe(GARAGE, link.searchParams.get("s")!)).toBe(true);
    expect(a.validUnsubscribe(GARAGE, "x".repeat(32))).toBe(false);
  });

  it("uses LINK_SIGNING_SECRET when set, whatever each app's auth secret is", async () => {
    const consoleApp = await signer({ BETTER_AUTH_SECRET: "c".repeat(40), LINK_SIGNING_SECRET: "l".repeat(40) });
    const sig = new URL(consoleApp.unsubscribeUrl(GARAGE)).searchParams.get("s")!;
    const garageApp = await signer({ BETTER_AUTH_SECRET: "g".repeat(40), LINK_SIGNING_SECRET: "l".repeat(40) });
    expect(garageApp.validUnsubscribe(GARAGE, sig)).toBe(true);
    // Without the shared key, different auth secrets break the link: the reason the setting exists.
    const mismatched = await signer({ BETTER_AUTH_SECRET: "g".repeat(40) });
    expect(mismatched.validUnsubscribe(GARAGE, sig)).toBe(false);
  });

  it("never accepts a signature for another garage", async () => {
    const a = await signer({ BETTER_AUTH_SECRET: "a".repeat(40) });
    const sig = new URL(a.unsubscribeUrl(GARAGE)).searchParams.get("s")!;
    expect(a.validUnsubscribe("01a23507-c110-7f8c-ab8b-aed5ce3d0ced", sig)).toBe(false);
  });
});
