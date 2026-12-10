import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { eq, inArray } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "@bms-carvolf/database/schema";

/*
 * The real Better Auth sign-in, as the garage app runs it (G1, G3, G6 in
 * docs/security/rbac-permission-matrix.md): sessions are tagged with the app, people without garage
 * access are refused, and every attempt lands in the security_event trail without the password
 * or the raw email. Only Next's request cookies are faked (the nextCookies plugin writes to them).
 */
vi.mock("next/headers", () => ({ headers: async () => new Headers(), cookies: async () => ({ get: () => undefined, set: () => undefined, delete: () => undefined }) }));

const url = process.env.TEST_DATABASE_URL;
const originalSurface = process.env.APP_SURFACE;

describe.skipIf(!url)("sign-in audit trail (integration)", () => {
  const pool = new Pool({ connectionString: url, max: 1 });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  const stamp = Date.now().toString().slice(-8);
  const email = `ae-${stamp}@example.test`;
  const password = `Correct-horse-${stamp}`;
  let userId = "";
  let garageId = "";
  let auth: (typeof import("@bms-carvolf/core/server/auth/auth"))["auth"];

  const headers = () => new Headers({ "user-agent": "Vitest", "x-forwarded-for": "203.0.113.57" });
  const eventsFor = (id: string) => db.select().from(schema.securityEvent).where(eq(schema.securityEvent.userId, id));
  async function signIn(pw: string, as = email) {
    try {
      await auth.api.signInEmail({ body: { email: as, password: pw }, headers: headers() });
      return "ok";
    } catch (err) {
      return (err as { status?: string }).status ?? "error";
    }
  }

  beforeAll(async () => {
    // The garage app's policy; read when the auth instance is first created.
    process.env.APP_SURFACE = "garage";
    process.env.TRUSTED_IP_HEADERS = "x-forwarded-for";
    ({ auth } = await import("@bms-carvolf/core/server/auth/auth"));
    const created = await auth.api.signUpEmail({ body: { email, password, name: "Audit Test" }, headers: headers() });
    userId = created.user.id;
    await db.delete(schema.session).where(eq(schema.session.userId, userId));
    const [g] = await db.insert(schema.garage).values({ code: `AE${stamp}`, name: "Audit Garage", status: "active" }).returning();
    garageId = g!.id;
  });

  afterAll(async () => {
    if (originalSurface === undefined) delete process.env.APP_SURFACE;
    else process.env.APP_SURFACE = originalSurface;
    delete process.env.TRUSTED_IP_HEADERS;
    await db.delete(schema.securityEvent).where(eq(schema.securityEvent.userId, userId));
    await db.delete(schema.securityEvent).where(inArray(schema.securityEvent.event, ["sign_in_failed"]));
    await db.delete(schema.staff).where(eq(schema.staff.garageId, garageId));
    await db.delete(schema.garage).where(eq(schema.garage.id, garageId));
    await db.delete(schema.user).where(eq(schema.user.id, userId));
    await pool.end();
  });

  it("records a wrong password against the account, without the password", async () => {
    expect(await signIn("wrong-password-1")).toBe("UNAUTHORIZED");
    const [e] = await eventsFor(userId);
    expect(e).toMatchObject({ event: "sign_in_failed", app: "garage", userId, emailHash: null, ipPrefix: "203.0.113.0/24", userAgent: "Vitest" });
    expect(JSON.stringify(e)).not.toContain("wrong-password-1");
  });

  it("records an unknown address only as a hash", async () => {
    const stranger = `nobody-${stamp}@example.test`;
    expect(await signIn("whatever-123", stranger)).toBe("UNAUTHORIZED");
    const rows = await db.select().from(schema.securityEvent).where(eq(schema.securityEvent.event, "sign_in_failed"));
    const mine = rows.filter((r) => r.userId === null);
    expect(mine.length).toBeGreaterThan(0);
    expect(mine.at(-1)!.emailHash).toMatch(/^[0-9a-f]{32}$/);
    expect(JSON.stringify(mine)).not.toContain(stranger);
  });

  it("refuses the right password without garage access, and ends that session", async () => {
    expect(await signIn(password)).toBe("FORBIDDEN");
    expect(await db.select().from(schema.session).where(eq(schema.session.userId, userId))).toHaveLength(0);
    expect((await eventsFor(userId)).map((e) => e.event)).toContain("sign_in_refused");
  });

  it("signs staff in with a garage-tagged session and records it", async () => {
    const [r] = await db.insert(schema.role).values({ garageId, key: "technician", name: "Technician", permissions: {} }).returning();
    await db.insert(schema.staff).values({ garageId, userId, roleId: r!.id, name: "Audit Test", phone: "+919811100009", employeeCode: "EMP-0001", status: "active" });
    expect(await signIn(password)).toBe("ok");
    const sessions = await db.select({ app: schema.session.app }).from(schema.session).where(eq(schema.session.userId, userId));
    expect(sessions).toEqual([{ app: "garage" }]);
    expect((await eventsFor(userId)).map((e) => e.event)).toEqual(expect.arrayContaining(["sign_in_failed", "sign_in_refused", "sign_in"]));
    await db.delete(schema.role).where(eq(schema.role.id, r!.id)).catch(() => undefined);
  });
});
