import { createHmac } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { desc, eq } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "@bms-carvolf/database/schema";

/*
 * Two-step sign-in for console accounts (G11, docs/security/rbac-permission-matrix.md), through the
 * real Better Auth endpoints as the console runs them. Only Next's request cookies are faked; the
 * session cookies travel between calls the way a browser would carry them.
 */
vi.mock("next/headers", () => ({ headers: async () => new Headers(), cookies: async () => ({ get: () => undefined, set: () => undefined, delete: () => undefined }) }));

const url = process.env.TEST_DATABASE_URL;
const originalSurface = process.env.APP_SURFACE;

/** RFC 6238 TOTP (SHA-1, 30 s, 6 digits), as any authenticator app computes it. */
function totp(base32Secret: string, at = Date.now()): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const c of base32Secret.replace(/=+$/, "").toUpperCase()) bits += alphabet.indexOf(c).toString(2).padStart(5, "0");
  const key = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 1000 / 30)));
  const h = createHmac("sha1", key).update(counter).digest();
  const o = h[h.length - 1]! & 0xf;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

/** Cookie jar: keeps what Set-Cookie sends back, like a browser. */
function jar() {
  const store = new Map<string, string>();
  return {
    take(res: Response) {
      for (const c of res.headers.getSetCookie()) {
        const [pair] = c.split(";");
        const [name, ...value] = pair!.split("=");
        if (/max-age=0/i.test(c) || value.join("=") === "") store.delete(name!.trim());
        else store.set(name!.trim(), value.join("="));
      }
      return res;
    },
    headers: () => new Headers({ cookie: [...store].map(([k, v]) => `${k}=${v}`).join("; "), "user-agent": "Vitest" }),
    has: (part: string) => [...store.keys()].some((k) => k.includes(part)),
  };
}

describe.skipIf(!url)("two-step sign-in on the console (integration)", () => {
  const pool = new Pool({ connectionString: url, max: 1 });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  const stamp = Date.now().toString().slice(-8);
  const email = `mfa-${stamp}@example.test`;
  const password = `Console-pass-${stamp}`;
  let userId = "";
  let secret = "";
  let backupCodes: string[] = [];
  let auth: (typeof import("@bms-carvolf/core/server/auth/auth"))["auth"];

  const events = async () => (await db.select({ event: schema.securityEvent.event }).from(schema.securityEvent).where(eq(schema.securityEvent.userId, userId))).map((e) => e.event);
  const sessions = () => db.select({ app: schema.session.app }).from(schema.session).where(eq(schema.session.userId, userId));

  async function passwordStep(browser: ReturnType<typeof jar>) {
    const res = browser.take(await auth.api.signInEmail({ body: { email, password }, headers: browser.headers(), asResponse: true }));
    return { status: res.status, body: (await res.json()) as Record<string, unknown> };
  }

  beforeAll(async () => {
    process.env.APP_SURFACE = "console";
    ({ auth } = await import("@bms-carvolf/core/server/auth/auth"));
    const created = await auth.api.signUpEmail({ body: { email, password, name: "Console Admin" }, headers: new Headers() });
    userId = created.user.id;
    await db.delete(schema.session).where(eq(schema.session.userId, userId));
    await db.insert(schema.platformAdmin).values({ userId, role: "super_admin", status: "active", areas: [] });
  });

  afterAll(async () => {
    if (originalSurface === undefined) delete process.env.APP_SURFACE;
    else process.env.APP_SURFACE = originalSurface;
    await db.delete(schema.securityEvent).where(eq(schema.securityEvent.userId, userId));
    await db.delete(schema.platformAdmin).where(eq(schema.platformAdmin.userId, userId));
    await db.delete(schema.user).where(eq(schema.user.id, userId));
    await pool.end();
  });

  it("enrols: password, authenticator secret, then a first code turns it on", async () => {
    const browser = jar();
    const first = await passwordStep(browser);
    expect(first.status).toBe(200);
    expect(first.body.twoFactorRedirect).toBeUndefined(); // not set up yet: a session that opens only set-up

    const enable = await auth.api.enableTwoFactor({ body: { password }, headers: browser.headers() });
    if (enable.method !== "totp") throw new Error("expected an authenticator (TOTP) set-up");
    secret = new URL(enable.totpURI).searchParams.get("secret")!;
    backupCodes = enable.backupCodes;
    expect(new URL(enable.totpURI).searchParams.get("issuer")).toBe("CarVolf Console");
    expect(backupCodes).toHaveLength(10);
    // Not on until a code confirms the authenticator.
    expect((await db.select({ on: schema.user.twoFactorEnabled }).from(schema.user).where(eq(schema.user.id, userId)))[0]!.on).toBe(false);

    browser.take(await auth.api.verifyTOTP({ body: { code: totp(secret) }, headers: browser.headers(), asResponse: true }));
    expect((await db.select({ on: schema.user.twoFactorEnabled }).from(schema.user).where(eq(schema.user.id, userId)))[0]!.on).toBe(true);
    // The secret is stored encrypted, never as the base32 the authenticator shows.
    const [stored] = await db.select({ secret: schema.twoFactor.secret }).from(schema.twoFactor).where(eq(schema.twoFactor.userId, userId));
    expect(stored!.secret).not.toContain(secret);
    expect(await events()).toContain("mfa_enrolled");
  });

  it("then a password alone gives no session, only a code challenge", async () => {
    await db.delete(schema.session).where(eq(schema.session.userId, userId));
    const browser = jar();
    const step = await passwordStep(browser);
    expect(step.body.twoFactorRedirect).toBe(true);
    expect(await sessions()).toEqual([]);
    expect(await events()).toContain("mfa_challenge");

    // A wrong code is refused and recorded; the right one makes a console session.
    await expect(auth.api.verifyTOTP({ body: { code: "000000" }, headers: browser.headers() })).rejects.toMatchObject({ status: "UNAUTHORIZED" });
    expect(await events()).toContain("mfa_failed");
    browser.take(await auth.api.verifyTOTP({ body: { code: totp(secret) }, headers: browser.headers(), asResponse: true }));
    expect(await sessions()).toEqual([{ app: "console" }]);
    expect(await events()).toContain("sign_in");
  });

  it("trusts a device on request: no code there for 30 days, ended by losing the console", async () => {
    await db.delete(schema.session).where(eq(schema.session.userId, userId));
    const trusted = jar();
    await passwordStep(trusted);
    trusted.take(await auth.api.verifyTOTP({ body: { code: totp(secret), trustDevice: true }, headers: trusted.headers(), asResponse: true }));
    expect(trusted.has("trust_device")).toBe(true);
    expect(await events()).toContain("mfa_device_trusted");

    // Same browser, password only: signed in, through the console's access rule, and recorded.
    await db.delete(schema.session).where(eq(schema.session.userId, userId));
    const again = await passwordStep(trusted);
    expect(again.status).toBe(200);
    expect(again.body.twoFactorRedirect).toBeUndefined();
    expect(await sessions()).toEqual([{ app: "console" }]);
    const [last] = await db
      .select({ event: schema.securityEvent.event, detail: schema.securityEvent.detail })
      .from(schema.securityEvent)
      .where(eq(schema.securityEvent.userId, userId))
      .orderBy(desc(schema.securityEvent.createdAt))
      .limit(1);
    expect(last).toMatchObject({ event: "sign_in", detail: { mfa: "trusted_device" } });

    // Another browser still needs the code.
    await db.delete(schema.session).where(eq(schema.session.userId, userId));
    expect((await passwordStep(jar())).body.twoFactorRedirect).toBe(true);

    // A disabled admin is refused even on the trusted browser (the access rule still runs).
    await db.update(schema.platformAdmin).set({ status: "disabled" }).where(eq(schema.platformAdmin.userId, userId));
    expect((await passwordStep(trusted)).status).toBe(403);
    expect(await sessions()).toEqual([]);
    await db.update(schema.platformAdmin).set({ status: "active" }).where(eq(schema.platformAdmin.userId, userId));

    // Losing the console (disable, two-step reset) forgets the device: the code is asked again.
    const { revokeAppSessions } = await import("@bms-carvolf/core/server/auth/revoke");
    await revokeAppSessions(db, [userId], "console", { reason: "test" });
    expect((await passwordStep(trusted)).body.twoFactorRedirect).toBe(true);
  });

  it("refuses to switch two-step sign-in off", async () => {
    await db.delete(schema.session).where(eq(schema.session.userId, userId));
    const browser = jar();
    await passwordStep(browser);
    browser.take(await auth.api.verifyTOTP({ body: { code: totp(secret) }, headers: browser.headers(), asResponse: true }));
    await expect(auth.api.disableTwoFactor({ body: { password }, headers: browser.headers() })).rejects.toMatchObject({ status: "FORBIDDEN" });
    expect((await db.select({ on: schema.user.twoFactorEnabled }).from(schema.user).where(eq(schema.user.id, userId)))[0]!.on).toBe(true);
  });

  it("accepts each backup code once", async () => {
    await db.delete(schema.session).where(eq(schema.session.userId, userId));
    const code = backupCodes[0]!;
    const first = jar();
    await passwordStep(first);
    first.take(await auth.api.verifyBackupCode({ body: { code }, headers: first.headers(), asResponse: true }));
    expect(await sessions()).toEqual([{ app: "console" }]);
    expect(await events()).toContain("mfa_backup_code_used");

    const again = jar();
    await passwordStep(again);
    await expect(auth.api.verifyBackupCode({ body: { code }, headers: again.headers() })).rejects.toBeTruthy();
  });
});
