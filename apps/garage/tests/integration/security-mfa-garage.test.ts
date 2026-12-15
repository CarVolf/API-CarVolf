import { createHmac } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { desc, eq } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "@bms-carvolf/database/schema";

/*
 * Optional two-step sign-in on the garage app (F-21, docs/security/rbac-permission-matrix.md),
 * through the real Better Auth endpoints as the garage app runs them: a staff member turns it on,
 * is asked for a code, and turns it off with their password. A CarVolf console admin's two-step
 * sign-in stays the console's: the garage app neither asks them for a code it can't check nor lets
 * them change it.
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

describe.skipIf(!url)("optional two-step sign-in on the garage app (integration)", () => {
  const pool = new Pool({ connectionString: url, max: 1 });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  const stamp = Date.now().toString().slice(-8);
  const people = {
    staff: { email: `g-mfa-${stamp}@example.test`, password: `Garage-pass-${stamp}`, id: "" },
    admin: { email: `g-mfa-admin-${stamp}@example.test`, password: `Garage-admin-${stamp}`, id: "" },
  };
  let garageId = "";
  let auth: (typeof import("@bms-carvolf/core/server/auth/auth"))["auth"];

  const flag = async (id: string) => (await db.select({ on: schema.user.twoFactorEnabled }).from(schema.user).where(eq(schema.user.id, id)))[0]!.on;
  const events = async (id: string) => (await db.select({ event: schema.securityEvent.event }).from(schema.securityEvent).where(eq(schema.securityEvent.userId, id)).orderBy(desc(schema.securityEvent.createdAt))).map((e) => e.event);

  async function passwordStep(who: { email: string; password: string }, browser: ReturnType<typeof jar>) {
    const res = browser.take(await auth.api.signInEmail({ body: { email: who.email, password: who.password }, headers: browser.headers(), asResponse: true }));
    return { status: res.status, body: (await res.json()) as Record<string, unknown> };
  }

  beforeAll(async () => {
    process.env.APP_SURFACE = "garage";
    ({ auth } = await import("@bms-carvolf/core/server/auth/auth"));
    const [g] = await db.insert(schema.garage).values({ code: `GM${stamp}`, name: "Two-Step Garage", status: "active" }).returning();
    garageId = g!.id;
    const [role] = await db.insert(schema.role).values({ garageId, key: "advisor", name: "Service Advisor", permissions: {} }).returning();
    let n = 0;
    for (const who of Object.values(people)) {
      const created = await auth.api.signUpEmail({ body: { email: who.email, password: who.password, name: "Two-Step Person" }, headers: new Headers() });
      who.id = created.user.id;
      await db.insert(schema.staff).values({ garageId, userId: who.id, employeeCode: `E${++n}`, name: "Two-Step Person", email: who.email, phone: `+9198000000${n}0`, roleId: role!.id, status: "active" });
    }
    for (const who of Object.values(people)) await db.delete(schema.session).where(eq(schema.session.userId, who.id));
    // The admin is also a console admin, with two-step sign-in the console set up (its own key: unreadable here).
    await db.insert(schema.platformAdmin).values({ userId: people.admin.id, role: "super_admin", status: "active", areas: [] });
    await db.insert(schema.twoFactor).values({ id: `tf-${stamp}`, userId: people.admin.id, secret: "console-encrypted-secret", backupCodes: "console-encrypted-codes" });
    await db.update(schema.user).set({ twoFactorEnabled: true }).where(eq(schema.user.id, people.admin.id));
  });

  afterAll(async () => {
    if (originalSurface === undefined) delete process.env.APP_SURFACE;
    else process.env.APP_SURFACE = originalSurface;
    for (const who of Object.values(people)) {
      await db.delete(schema.securityEvent).where(eq(schema.securityEvent.userId, who.id));
      await db.delete(schema.platformAdmin).where(eq(schema.platformAdmin.userId, who.id));
    }
    if (garageId) await db.delete(schema.garage).where(eq(schema.garage.id, garageId));
    for (const who of Object.values(people)) await db.delete(schema.user).where(eq(schema.user.id, who.id));
    await pool.end();
  });

  it("is off until the person turns it on; then a password alone only gets a code challenge", async () => {
    const who = people.staff;
    const browser = jar();
    const first = await passwordStep(who, browser);
    expect(first.status).toBe(200);
    expect(first.body.twoFactorRedirect).toBeUndefined();

    const enable = await auth.api.enableTwoFactor({ body: { password: who.password }, headers: browser.headers() });
    if (enable.method !== "totp") throw new Error("expected an authenticator (TOTP) set-up");
    const secret = new URL(enable.totpURI).searchParams.get("secret")!;
    expect(new URL(enable.totpURI).searchParams.get("issuer")).toBe("CarVolf Garage");
    browser.take(await auth.api.verifyTOTP({ body: { code: totp(secret) }, headers: browser.headers(), asResponse: true }));
    expect(await flag(who.id)).toBe(true);

    const fresh = jar();
    const step = await passwordStep(who, fresh);
    expect(step.body.twoFactorRedirect).toBe(true);
    expect(fresh.has("session_token")).toBe(false);
    fresh.take(await auth.api.verifyTOTP({ body: { code: totp(secret) }, headers: fresh.headers(), asResponse: true }));
    const [s] = await db.select({ app: schema.session.app }).from(schema.session).where(eq(schema.session.userId, who.id)).orderBy(desc(schema.session.createdAt)).limit(1);
    expect(s?.app).toBe("garage");

    // Off again: the password is required, and it's recorded.
    await expect(auth.api.disableTwoFactor({ body: { password: "wrong-password-123" }, headers: fresh.headers() })).rejects.toBeTruthy();
    expect(await flag(who.id)).toBe(true);
    await auth.api.disableTwoFactor({ body: { password: who.password }, headers: fresh.headers() });
    expect(await flag(who.id)).toBe(false);
    expect(await events(who.id)).toContain("mfa_disabled");
    expect((await passwordStep(who, jar())).body.twoFactorRedirect).toBeUndefined();
  });

  it("leaves a console admin's two-step sign-in to the console", async () => {
    const who = people.admin;
    const browser = jar();
    const step = await passwordStep(who, browser);
    // Not asked for a code the garage app can't check: signed in with the password, as before.
    expect(step.status).toBe(200);
    expect(step.body.twoFactorRedirect).toBeUndefined();
    expect(browser.has("session_token")).toBe(true);
    // And can't change it here.
    await expect(auth.api.disableTwoFactor({ body: { password: who.password }, headers: browser.headers() })).rejects.toMatchObject({ status: "FORBIDDEN" });
    await expect(auth.api.enableTwoFactor({ body: { password: who.password }, headers: browser.headers() })).rejects.toMatchObject({ status: "FORBIDDEN" });
    expect(await flag(who.id)).toBe(true);
    const [kept] = await db.select({ secret: schema.twoFactor.secret }).from(schema.twoFactor).where(eq(schema.twoFactor.userId, who.id));
    expect(kept?.secret).toBe("console-encrypted-secret");
  });
});
