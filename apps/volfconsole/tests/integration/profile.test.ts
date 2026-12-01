import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { and, eq } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "@bms-carvolf/database/schema";
import { sessionPolicy } from "@bms-carvolf/authorization/session-policy";
import { appSurface } from "@bms-carvolf/authorization/surface";

/*
 * My Profile actions through the real session lookup (getContext). Only the edges are faked:
 * Better Auth's session read and password hashing, and Next's request headers and cookies.
 */
const auth = vi.hoisted(() => ({ user: null as null | { id: string; name: string; email: string }, sessionId: "" }));
vi.mock("next/headers", () => ({ headers: async () => new Headers(), cookies: async () => ({ get: () => undefined }) }));
vi.mock("next/cache", () => ({ cacheLife: () => undefined, cacheTag: () => undefined }));
vi.mock("@/server/auth/auth", async () => {
  const { db } = await import("@/server/db");
  const s = await import("@bms-carvolf/database/schema");
  const { eq: same } = await import("drizzle-orm");
  return {
    auth: {
      api: { getSession: async () => (auth.user ? { user: auth.user, session: { id: auth.sessionId, createdAt: new Date() } } : null) },
      $context: Promise.resolve({
        password: { hash: async (p: string) => `h:${p}`, verify: async ({ hash, password }: { hash: string; password: string }) => hash === `h:${password}` },
        internalAdapter: { findAccounts: (userId: string) => db.select().from(s.account).where(same(s.account.userId, userId)) },
      }),
    },
  };
});

const url = process.env.TEST_DATABASE_URL;
/** Sessions here are this app's own: each app refuses the other's (session-policy.ts). */
const APP = sessionPolicy(appSurface()).app;

describe.skipIf(!url)("my profile (integration)", () => {
  const pool = new Pool({ connectionString: url, max: 1 });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  const stamp = Date.now().toString().slice(-8);
  const userId = `prof-${stamp}`;
  let garageId = "";
  let staffId = "";

  beforeAll(async () => {
    await db.insert(schema.user).values({ id: userId, name: "Ravi Kumar", email: `${userId}@example.test` });
    await db.insert(schema.account).values({ id: `acc-${stamp}`, accountId: userId, providerId: "credential", userId, password: "h:old-password-1" });
    const [g] = await db.insert(schema.garage).values({ code: `PRF${stamp}`, name: "Profile Test Garage", status: "active" }).returning();
    garageId = g!.id;
    await db.insert(schema.branch).values({ garageId, code: "MAIN", name: "Main", isPrimary: true });
    const [r] = await db.insert(schema.role).values({ garageId, key: "technician", name: "Technician", permissions: {} }).returning();
    const [st] = await db.insert(schema.staff).values({ garageId, userId, roleId: r!.id, name: "Ravi Kumar", phone: "+919811122233", employeeCode: "EMP-0001", status: "active" }).returning();
    staffId = st!.id;
    const exp = new Date(Date.now() + 86_400_000);
    await db.insert(schema.session).values([
      { id: `s1-${stamp}`, token: `t1-${stamp}`, userId, expiresAt: exp, app: APP },
      { id: `s2-${stamp}`, token: `t2-${stamp}`, userId, expiresAt: exp, app: APP },
      { id: `s3-${stamp}`, token: `t3-${stamp}`, userId, expiresAt: exp, app: APP },
    ]);
    auth.user = { id: userId, name: "Ravi Kumar", email: `${userId}@example.test` };
    auth.sessionId = `s1-${stamp}`;
  });

  afterAll(async () => {
    await db.delete(schema.activityLog).where(eq(schema.activityLog.actorId, userId));
    if (garageId) await db.delete(schema.garage).where(eq(schema.garage.id, garageId));
    await db.delete(schema.user).where(eq(schema.user.id, userId));
    await pool.end();
    const real = await import("@/server/db");
    await real.db.$client.end();
  });

  it("updates the person's name and mobile, on their login and their staff record", async () => {
    const { updateMyProfile } = await import("@/features/account/profile-actions");
    const r = await updateMyProfile({ name: "Ravi K Sharma", phone: "97000 12345" });
    expect(r).toMatchObject({ ok: true });
    const [u] = await db.select().from(schema.user).where(eq(schema.user.id, userId));
    expect(u).toMatchObject({ name: "Ravi K Sharma", phone: "+919700012345" });
    const [st] = await db.select().from(schema.staff).where(eq(schema.staff.id, staffId));
    expect(st).toMatchObject({ name: "Ravi K Sharma", phone: "+919700012345" });
    // The console never loads garage memberships (G3), so here the person is a console account,
    // not garage staff: the mobile is optional, and clearing it keeps the staff record's number.
    auth.user = { ...auth.user!, name: "Ravi K Sharma" };
    const noPhone = await updateMyProfile({ name: "Ravi K Sharma", phone: "" });
    expect(noPhone.ok).toBe(true);
    const [kept] = await db.select({ phone: schema.staff.phone }).from(schema.staff).where(eq(schema.staff.id, staffId));
    expect(kept!.phone).toBe("+919700012345");
  });

  it("saves a recovery email that differs from the sign-in email", async () => {
    const { updateMyProfile } = await import("@/features/account/profile-actions");
    const [me] = await db.select({ email: schema.user.email, name: schema.user.name, phone: schema.user.phone }).from(schema.user).where(eq(schema.user.id, userId));
    const same = await updateMyProfile({ name: me!.name, phone: "97000 12345", recoveryEmail: me!.email.toUpperCase() });
    expect(same.ok).toBe(false);
    if (!same.ok) expect(same.fieldErrors?.recoveryEmail?.[0]).toMatch(/different email/);
    const r = await updateMyProfile({ name: me!.name, phone: "97000 12345", recoveryEmail: "  Ravi.Backup@Gmail.com " });
    expect(r).toMatchObject({ ok: true });
    const [u] = await db.select({ recoveryEmail: schema.user.recoveryEmail }).from(schema.user).where(eq(schema.user.id, userId));
    expect(u!.recoveryEmail).toBe("ravi.backup@gmail.com");
    expect((await updateMyProfile({ name: me!.name, phone: "97000 12345", recoveryEmail: "" })).ok).toBe(true);
    const [cleared] = await db.select({ recoveryEmail: schema.user.recoveryEmail }).from(schema.user).where(eq(schema.user.id, userId));
    expect(cleared!.recoveryEmail).toBeNull();
  });

  it("changes the password only with the current one, and signs out the other devices", async () => {
    const { changeMyPassword } = await import("@/features/account/profile-actions");
    const wrong = await changeMyPassword({ current: "nope-nope-1", password: "new-password-2", confirm: "new-password-2" });
    expect(wrong.ok).toBe(false);
    if (!wrong.ok) expect(wrong.fieldErrors?.current?.[0]).toMatch(/current password/);

    const r = await changeMyPassword({ current: "old-password-1", password: "new-password-2", confirm: "new-password-2" });
    expect(r).toMatchObject({ ok: true });
    const [a] = await db.select().from(schema.account).where(and(eq(schema.account.userId, userId), eq(schema.account.providerId, "credential")));
    expect(a!.password).toBe("h:new-password-2");
    const left = await db.select({ id: schema.session.id }).from(schema.session).where(eq(schema.session.userId, userId));
    expect(left.map((x) => x.id)).toEqual([`s1-${stamp}`]);
  });

  it("signs out other devices and says when there are none", async () => {
    const exp = new Date(Date.now() + 86_400_000);
    await db.insert(schema.session).values({ id: `s4-${stamp}`, token: `t4-${stamp}`, userId, expiresAt: exp, app: APP });
    const { signOutOtherDevices } = await import("@/features/account/profile-actions");
    expect(await signOutOtherDevices()).toMatchObject({ ok: true, message: "Signed out 1 other device." });
    expect(await signOutOtherDevices()).toMatchObject({ ok: true, message: "No other devices were signed in." });
    const logs = await db.select({ summary: schema.activityLog.summary }).from(schema.activityLog).where(eq(schema.activityLog.actorId, userId));
    expect(logs.map((l) => l.summary)).toEqual(expect.arrayContaining(["Ravi K Sharma updated their profile", "Ravi K Sharma changed their password", "Ravi K Sharma signed out 1 other device"]));
  });
});
