import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { and, eq, inArray } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "@bms-carvolf/database/schema";
import { roleTemplate } from "@bms-carvolf/config/role-templates";

/*
 * Taking access away ends the sessions for that app at once, and only for that app (G5,
 * docs/security/rbac-permission-matrix.md). Runs the real actions through the real guards; only
 * Better Auth's cookie read, Next's headers/cookies and cache calls are faked.
 * Mandatory cases: a suspended garage can't act (8), a revoked session gets nothing (9).
 */
const current = vi.hoisted(() => ({ user: null as null | { id: string; name: string; email: string }, sessionId: "" }));
vi.mock("next/headers", () => ({ headers: async () => new Headers(), cookies: async () => ({ get: () => undefined }) }));
vi.mock("next/cache", () => ({ cacheLife: () => undefined, cacheTag: () => undefined, updateTag: () => undefined, revalidateTag: () => undefined, revalidatePath: () => undefined, refresh: () => undefined }));
vi.mock("@bms-carvolf/core/server/auth/auth", () => ({
  auth: { api: { getSession: async () => (current.user ? { user: current.user, session: { id: current.sessionId } } : null) } },
}));

const url = process.env.TEST_DATABASE_URL;
const originalSurface = process.env.APP_SURFACE;

describe.skipIf(!url)("session revocation (integration)", () => {
  const pool = new Pool({ connectionString: url, max: 1 });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  const stamp = Date.now().toString().slice(-8);
  const p = {
    owner: `rv-owner-${stamp}`,
    tech: `rv-tech-${stamp}`,
    twoGarages: `rv-two-${stamp}`,
    superAdmin: `rv-super-${stamp}`,
    admin: `rv-admin-${stamp}`,
  };
  const userIds = Object.values(p);
  const garageIds: string[] = [];
  const staffIds: Record<string, string> = {};
  let adminRowId = "";

  const sessionId = (who: string, app: string) => `rv-s-${who}-${app}`;
  async function session(who: string, app: "garage" | "console") {
    const id = sessionId(who, app);
    await db.insert(schema.session).values({ id, token: id, userId: who, app, expiresAt: new Date(Date.now() + 3_600_000) }).onConflictDoNothing();
    return id;
  }
  async function actAs(who: string, app: "garage" | "console") {
    current.user = { id: who, name: who, email: `${who}@example.test` };
    current.sessionId = await session(who, app);
    process.env.APP_SURFACE = app;
  }
  async function sessionsOf(who: string) {
    const rows = await db.select({ app: schema.session.app }).from(schema.session).where(eq(schema.session.userId, who));
    return rows.map((r) => r.app).sort();
  }

  async function makeGarage(code: string, members: [string, string][]) {
    const [g] = await db.insert(schema.garage).values({ code, name: `Garage ${code}`, status: "active" }).returning();
    garageIds.push(g!.id);
    await db.insert(schema.branch).values({ garageId: g!.id, code: "MAIN", name: "Main", isPrimary: true });
    await db.insert(schema.garageModuleOverride).values({ garageId: g!.id, moduleKey: "staff", enabled: true });
    const [admin] = await db.insert(schema.role).values({ garageId: g!.id, key: "garage_admin", name: "Garage Admin", permissions: roleTemplate("garage_admin")!.permissions }).returning();
    const [tech] = await db.insert(schema.role).values({ garageId: g!.id, key: "technician", name: "Technician", permissions: roleTemplate("technician")!.permissions }).returning();
    let n = 0;
    for (const [who, role] of members) {
      n += 1;
      const [s] = await db
        .insert(schema.staff)
        .values({ garageId: g!.id, userId: who, roleId: role === "admin" ? admin!.id : tech!.id, name: who, phone: `+9198111${stamp.slice(-3)}${n}0`.slice(0, 13), employeeCode: `EMP-000${n}`, status: "active" })
        .returning();
      staffIds[`${code}:${who}`] = s!.id;
    }
    return g!.id;
  }

  beforeAll(async () => {
    // Console accounts need two-step sign-in set up (G11); everyone here has it.
    await db.insert(schema.user).values(userIds.map((id) => ({ id, name: id, email: `${id}@example.test`, twoFactorEnabled: true })));
    await makeGarage(`RVA${stamp}`, [[p.owner, "admin"], [p.tech, "tech"], [p.twoGarages, "tech"]]);
    await makeGarage(`RVB${stamp}`, [[p.twoGarages, "admin"]]);
    await db.insert(schema.platformAdmin).values([
      { userId: p.superAdmin, role: "super_admin", status: "active", areas: [] },
      { userId: p.admin, role: "admin", status: "active", areas: ["garages"] },
    ]);
    adminRowId = (await db.select({ id: schema.platformAdmin.id }).from(schema.platformAdmin).where(eq(schema.platformAdmin.userId, p.admin)))[0]!.id;
  });

  afterEach(() => {
    current.user = null;
    if (originalSurface === undefined) delete process.env.APP_SURFACE;
    else process.env.APP_SURFACE = originalSurface;
  });

  afterAll(async () => {
    await db.delete(schema.session).where(inArray(schema.session.userId, userIds));
    await db.delete(schema.securityEvent).where(inArray(schema.securityEvent.userId, userIds));
    await db.delete(schema.platformAdmin).where(inArray(schema.platformAdmin.userId, userIds));
    for (const t of [schema.activityLog, schema.staff, schema.role, schema.branch, schema.garageModuleOverride]) await db.delete(t).where(inArray(t.garageId, garageIds));
    // Console actions log with no garage (activity_log.garage_id is null); clear them by actor.
    await db.delete(schema.activityLog).where(inArray(schema.activityLog.actorId, userIds));
    await db.delete(schema.garage).where(inArray(schema.garage.id, garageIds));
    await db.delete(schema.user).where(inArray(schema.user.id, userIds));
    await pool.end();
  });

  it("deactivating staff signs them out of the garage app and leaves their console session", async () => {
    await session(p.tech, "garage");
    await session(p.tech, "console");
    await actAs(p.owner, "garage");
    const { setStaffStatus } = await import("@bms-carvolf/core/features/staff/actions");
    expect(await setStaffStatus(staffIds[`RVA${stamp}:${p.tech}`]!, "disabled")).toMatchObject({ ok: true });
    expect(await sessionsOf(p.tech)).toEqual(["console"]);
    // The audit trail says whose sessions ended, in which app, why, and who did it (G6).
    const events = await db.select().from(schema.securityEvent).where(eq(schema.securityEvent.userId, p.tech));
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ event: "session_revoked", actorId: p.owner, detail: { app: "garage", reason: "staff_deactivated", sessions: 1 } });
    expect(JSON.stringify(events[0])).not.toMatch(/rv-s-/); // never a session id or token
  });

  it("keeps the garage session of someone who still works at another garage", async () => {
    await session(p.twoGarages, "garage");
    await actAs(p.owner, "garage");
    const { setStaffStatus } = await import("@bms-carvolf/core/features/staff/actions");
    expect(await setStaffStatus(staffIds[`RVA${stamp}:${p.twoGarages}`]!, "disabled")).toMatchObject({ ok: true });
    expect(await sessionsOf(p.twoGarages)).toEqual(["garage"]);
    // Their context no longer offers the garage they lost.
    await actAs(p.twoGarages, "garage");
    const { getContext } = await import("@bms-carvolf/core/server/auth/session");
    const ctx = await getContext();
    expect(ctx?.memberships.map((m) => m.garageName)).toEqual([`Garage RVB${stamp}`]);
  });

  it("suspending a garage signs its people out, and a suspended garage can't act (case 8)", async () => {
    await session(p.owner, "garage");
    await actAs(p.superAdmin, "console");
    const { setGarageStatus } = await import("@bms-carvolf/core/features/platform/garages/actions");
    expect(await setGarageStatus(garageIds[0]!, { status: "suspended", reason: "Unpaid for three months" })).toMatchObject({ ok: true });
    expect(await sessionsOf(p.owner)).toEqual([]);
    // Signing in again gets a session, but nothing in a suspended garage works.
    await actAs(p.owner, "garage");
    const { assertCan, ForbiddenError } = await import("@bms-carvolf/core/server/auth/session");
    await expect(assertCan("staff", "view")).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("a Super Admin can reset another admin's two-step sign-in, with a reason, never their own", async () => {
    await db.insert(schema.twoFactor).values({ id: `rv-2fa-${stamp}`, secret: "encrypted", backupCodes: "encrypted", userId: p.admin });
    await session(p.admin, "console");
    await session(p.admin, "garage");
    const { resetAdminMfa } = await import("@bms-carvolf/core/features/platform/admins/actions");
    const superRow = (await db.select({ id: schema.platformAdmin.id }).from(schema.platformAdmin).where(eq(schema.platformAdmin.userId, p.superAdmin)))[0]!.id;

    await actAs(p.superAdmin, "console");
    expect(await resetAdminMfa(superRow, { reason: "Testing my own account" })).toMatchObject({ ok: false, message: expect.stringMatching(/own two-step/) });
    expect(await resetAdminMfa(adminRowId, { reason: "" })).toMatchObject({ ok: false, fieldErrors: { reason: [expect.any(String)] } });

    // An Admin (not Super Admin) can't do it at all.
    await actAs(p.admin, "console");
    expect(await resetAdminMfa(superRow, { reason: "Trying to reset a Super Admin" })).toMatchObject({ ok: false });

    await actAs(p.superAdmin, "console");
    expect(await resetAdminMfa(adminRowId, { reason: "Lost phone, confirmed on a video call" })).toMatchObject({ ok: true });
    expect(await db.select().from(schema.twoFactor).where(eq(schema.twoFactor.userId, p.admin))).toHaveLength(0);
    expect((await db.select({ on: schema.user.twoFactorEnabled }).from(schema.user).where(eq(schema.user.id, p.admin)))[0]!.on).toBe(false);
    expect(await sessionsOf(p.admin)).toEqual(["garage"]);
    const [event] = await db.select().from(schema.securityEvent).where(and(eq(schema.securityEvent.userId, p.admin), eq(schema.securityEvent.event, "mfa_reset")));
    expect(event).toMatchObject({ actorId: p.superAdmin, detail: { reason: "Lost phone, confirmed on a video call" } });

    // Signing in again, their password opens only set-up.
    await actAs(p.admin, "console");
    const { getContext, homeFor } = await import("@bms-carvolf/core/server/auth/session");
    const ctx = await getContext();
    expect(ctx?.mustSetUpMfa).toBe(true);
    expect(homeFor(ctx!)).toBe("/two-factor");
    await db.update(schema.user).set({ twoFactorEnabled: true }).where(eq(schema.user.id, p.admin));
    await db.delete(schema.session).where(and(eq(schema.session.userId, p.admin), eq(schema.session.app, "console")));
  });

  it("disabling a console admin ends their console session at once and keeps their garage one (case 9)", async () => {
    await session(p.admin, "garage");
    await actAs(p.admin, "console");
    const { assertPlatform } = await import("@bms-carvolf/core/server/auth/session");
    expect((await assertPlatform("garages")).platform.role).toBe("admin");

    await actAs(p.superAdmin, "console");
    const { setAdminStatus } = await import("@bms-carvolf/core/features/platform/admins/actions");
    expect(await setAdminStatus(adminRowId, "disabled")).toMatchObject({ ok: true });
    expect(await sessionsOf(p.admin)).toEqual(["garage"]);
    const revoked = await db.select({ event: schema.securityEvent.event, detail: schema.securityEvent.detail }).from(schema.securityEvent).where(eq(schema.securityEvent.userId, p.admin));
    expect(revoked.filter((e) => (e.detail as { reason?: string } | null)?.reason === "console_admin_disabled")).toEqual([
      { event: "session_revoked", detail: { app: "console", reason: "console_admin_disabled", sessions: 1 } },
    ]);

    // The revoked session id no longer opens anything.
    current.user = { id: p.admin, name: p.admin, email: `${p.admin}@example.test` };
    current.sessionId = sessionId(p.admin, "console");
    const { getContext, assertPlatform: again, ForbiddenError } = await import("@bms-carvolf/core/server/auth/session");
    expect(await getContext()).toBeNull();
    await expect(again()).rejects.toBeInstanceOf(ForbiddenError);
    expect(await db.select().from(schema.session).where(and(eq(schema.session.userId, p.admin), eq(schema.session.app, "console")))).toHaveLength(0);
  });
});
