import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { eq, inArray } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "@bms-carvolf/database/schema";
import { signInRefusal } from "@bms-carvolf/authorization/surface";

/*
 * Garage and VolfConsole are separate security domains (docs/security/rbac-permission-matrix.md,
 * G1 and G3). This runs the real DAL (getContext and the guards) against the database with the
 * app switched between garage and console. Only the edges are faked: Better Auth's cookie read
 * (it returns the session id under test), Next's headers/cookies and cacheLife.
 *
 * Covers the mandatory cases: a Garage Admin can't reach the console (1, 10), garage staff can't
 * reach console actions (2), a revoked session gets nothing (9), and access comes from the
 * database, never from what the client sends (11).
 */
const current = vi.hoisted(() => ({ user: null as null | { id: string; name: string; email: string }, sessionId: "" }));
vi.mock("next/headers", () => ({ headers: async () => new Headers(), cookies: async () => ({ get: () => undefined }) }));
vi.mock("next/cache", () => ({ cacheLife: () => undefined, cacheTag: () => undefined }));
vi.mock("@bms-carvolf/core/server/auth/auth", () => ({
  auth: { api: { getSession: async () => (current.user ? { user: current.user, session: { id: current.sessionId } } : null) } },
}));

const url = process.env.TEST_DATABASE_URL;
const originalSurface = process.env.APP_SURFACE;

describe.skipIf(!url)("app boundary: Garage and VolfConsole (integration)", () => {
  const pool = new Pool({ connectionString: url, max: 1 });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  const stamp = Date.now().toString().slice(-8);
  const people = {
    garageAdmin: `ab-gadmin-${stamp}`,
    consoleAdmin: `ab-cadmin-${stamp}`,
    both: `ab-both-${stamp}`,
  };
  const userIds = Object.values(people);
  let garageId = "";

  /** Signs `who` in to `app` with a real session row tagged by the app that made it. */
  async function signIn(who: string, app: "garage" | "console" | "local") {
    const id = `ab-s-${who}-${app}`;
    await db.insert(schema.session).values({ id, token: id, userId: who, app, expiresAt: new Date(Date.now() + 3_600_000) }).onConflictDoNothing();
    current.user = { id: who, name: who, email: `${who}@example.test` };
    current.sessionId = id;
    return id;
  }

  async function as(surface: "garage" | "console") {
    process.env.APP_SURFACE = surface;
    return import("@bms-carvolf/core/server/auth/session");
  }

  beforeAll(async () => {
    // Console accounts here have two-step sign-in set up; the gate for those who haven't is tested below.
    await db.insert(schema.user).values(userIds.map((id) => ({ id, name: id, email: `${id}@example.test`, twoFactorEnabled: true })));
    const [g] = await db.insert(schema.garage).values({ code: `AB${stamp}`, name: "Boundary Test Garage", status: "active" }).returning();
    garageId = g!.id;
    await db.insert(schema.branch).values({ garageId, code: "MAIN", name: "Main", isPrimary: true });
    const [r] = await db.insert(schema.role).values({ garageId, key: "garage_admin", name: "Garage Admin", permissions: { staff: ["view", "settings"] } }).returning();
    await db.insert(schema.staff).values([
      { garageId, userId: people.garageAdmin, roleId: r!.id, name: "Garage Admin", phone: "+919811100001", employeeCode: "EMP-0001", status: "active" },
      { garageId, userId: people.both, roleId: r!.id, name: "Both Apps", phone: "+919811100002", employeeCode: "EMP-0002", status: "active" },
    ]);
    await db.insert(schema.platformAdmin).values([
      { userId: people.consoleAdmin, role: "super_admin", status: "active", areas: [] },
      { userId: people.both, role: "admin", status: "active", areas: ["garages"] },
    ]);
  });

  afterEach(() => {
    current.user = null;
    if (originalSurface === undefined) delete process.env.APP_SURFACE;
    else process.env.APP_SURFACE = originalSurface;
  });

  afterAll(async () => {
    await db.delete(schema.session).where(inArray(schema.session.userId, userIds));
    await db.delete(schema.platformAdmin).where(inArray(schema.platformAdmin.userId, userIds));
    await db.delete(schema.staff).where(eq(schema.staff.garageId, garageId));
    await db.delete(schema.role).where(eq(schema.role.garageId, garageId));
    await db.delete(schema.branch).where(eq(schema.branch.garageId, garageId));
    await db.delete(schema.garage).where(eq(schema.garage.id, garageId));
    await db.delete(schema.user).where(inArray(schema.user.id, userIds));
    await pool.end();
  });

  it("a Garage Admin works in the garage app and gets nothing from the console", async () => {
    await signIn(people.garageAdmin, "garage");
    const garageApp = await as("garage");
    const ctx = await garageApp.assertGarage();
    expect(ctx.garage.id).toBe(garageId);
    expect(ctx.platform).toBeNull();

    // Even with a console-tagged session, a Garage Admin has no console record.
    await signIn(people.garageAdmin, "console");
    const consoleApp = await as("console");
    await expect(consoleApp.assertPlatform()).rejects.toBeInstanceOf(consoleApp.ForbiddenError);
    await expect(consoleApp.assertPlatform("garages")).rejects.toBeInstanceOf(consoleApp.ForbiddenError);
    expect(signInRefusal("console", { consoleAdmin: null, garageStaff: true })).not.toBeNull();
  });

  it("a console Super Admin gets no garage access from the console record alone", async () => {
    await signIn(people.consoleAdmin, "garage");
    const garageApp = await as("garage");
    const ctx = await garageApp.getContext();
    expect(ctx?.platform).toBeNull();
    expect(ctx?.garage).toBeNull();
    await expect(garageApp.assertGarage()).rejects.toBeInstanceOf(garageApp.ForbiddenError);
    // The garage app's console guard refuses outright.
    await expect(garageApp.assertPlatform()).rejects.toBeInstanceOf(garageApp.ForbiddenError);

    await signIn(people.consoleAdmin, "console");
    const consoleApp = await as("console");
    expect((await consoleApp.assertPlatform()).platform.role).toBe("super_admin");
  });

  it("someone provisioned in both apps gets each context only in its own app", async () => {
    await signIn(people.both, "garage");
    const inGarage = await (await as("garage")).getContext();
    expect(inGarage?.garage?.id).toBe(garageId);
    expect(inGarage?.platform).toBeNull();

    await signIn(people.both, "console");
    const inConsole = await (await as("console")).getContext();
    expect(inConsole?.platform?.role).toBe("admin");
    expect(inConsole?.memberships).toEqual([]);
    expect(inConsole?.garage).toBeNull();
  });

  it("refuses a session made by the other app", async () => {
    await signIn(people.both, "garage");
    expect(await (await as("console")).getContext()).toBeNull();
    await signIn(people.both, "console");
    expect(await (await as("garage")).getContext()).toBeNull();
  });

  it("refuses a revoked session at once and an untagged session always", async () => {
    const id = await signIn(people.garageAdmin, "garage");
    const garageApp = await as("garage");
    expect(await garageApp.getContext()).not.toBeNull();
    await db.delete(schema.session).where(eq(schema.session.id, id));
    expect(await garageApp.getContext()).toBeNull();
    await expect(garageApp.assertCan("staff", "view")).rejects.toBeInstanceOf(garageApp.ForbiddenError);

    // A session from before sessions were tagged (app is null) is refused too.
    const legacy = `ab-legacy-${stamp}`;
    await db.insert(schema.session).values({ id: legacy, token: legacy, userId: people.garageAdmin, expiresAt: new Date(Date.now() + 3_600_000) });
    current.user = { id: people.garageAdmin, name: "x", email: "x@example.test" };
    current.sessionId = legacy;
    expect(await garageApp.getContext()).toBeNull();
  });

  it("a console account without two-step sign-in opens only the set-up page; the garage app doesn't ask", async () => {
    await db.update(schema.user).set({ twoFactorEnabled: false }).where(eq(schema.user.id, people.both));
    try {
      await signIn(people.both, "console");
      const consoleApp = await as("console");
      const ctx = await consoleApp.getContext();
      expect(ctx?.mustSetUpMfa).toBe(true);
      expect(consoleApp.homeFor(ctx!)).toBe("/two-factor");
      await expect(consoleApp.assertPlatform()).rejects.toThrow(/two-step sign-in/);

      await signIn(people.both, "garage");
      const garageApp = await as("garage");
      const inGarage = await garageApp.getContext();
      expect(inGarage?.mustSetUpMfa).toBe(false);
      expect((await garageApp.assertGarage()).garage.id).toBe(garageId);
    } finally {
      await db.update(schema.user).set({ twoFactorEnabled: true }).where(eq(schema.user.id, people.both));
    }
  });

  it("an Admin's console areas come from the database, not the request", async () => {
    await signIn(people.both, "console");
    const consoleApp = await as("console");
    expect((await consoleApp.assertPlatform("garages")).platform.areas).toEqual(["garages"]);
    await expect(consoleApp.assertPlatform("plans", { superAdmin: true })).rejects.toBeInstanceOf(consoleApp.ForbiddenError);
    await expect(consoleApp.assertPlatform("admins")).rejects.toBeInstanceOf(consoleApp.ForbiddenError);
  });
});
