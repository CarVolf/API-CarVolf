import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { inArray } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "@bms-carvolf/database/schema";

/*
 * getContext reads the garage-dependent rows (staff record and branch assignments, branches, plan
 * modules, overrides, workflow) in the same round as the memberships, for the garage the database
 * expects the memberships to choose. These cases check that the guess never changes the result:
 * the chosen garage, its branches and its modules are exactly those of the garage the membership
 * rules pick, never a mix of two garages. Runs the real DAL on the garage app's surface; only
 * Next's headers/cookies, cacheLife and Better Auth's session read are faked.
 */
const current = vi.hoisted(() => ({
  user: null as null | { id: string; name: string; email: string },
  sessionId: "",
  cookies: {} as Record<string, string>,
}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ cookie: "x=1" }),
  cookies: async () => ({ get: (name: string) => (name in current.cookies ? { name, value: current.cookies[name] } : undefined) }),
}));
vi.mock("next/cache", () => ({ cacheLife: () => undefined, cacheTag: () => undefined }));
vi.mock("@bms-carvolf/core/server/auth/auth", () => ({
  auth: { api: { getSession: async () => (current.user ? { user: current.user, session: { id: current.sessionId } } : null) } },
}));

const url = process.env.TEST_DATABASE_URL;
const originalSurface = process.env.APP_SURFACE;

describe.skipIf(!url)("getContext reads the garage in one round (integration)", () => {
  const pool = new Pool({ connectionString: url, max: 1 });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  const stamp = Date.now().toString().slice(-8);
  const person = `round-${stamp}`;
  const g = { a: "", b: "", c: "" };
  const b = { aMain: "", bMain: "", bSecond: "" };
  const plans: string[] = [];

  /** Fresh module state per call, so React's per-request cache() never carries a result over. */
  async function contextFor(cookies: Record<string, string> = {}, sessionId = `round-s-${stamp}`) {
    vi.resetModules();
    current.user = { id: person, name: person, email: `${person}@example.test` };
    current.sessionId = sessionId;
    current.cookies = cookies;
    const { getContext } = await import("@bms-carvolf/core/server/auth/session");
    return getContext();
  }

  beforeAll(async () => {
    process.env.APP_SURFACE = "garage";
    await db.insert(schema.user).values({ id: person, name: person, email: `${person}@example.test` });
    await db.insert(schema.session).values({ id: `round-s-${stamp}`, token: `round-s-${stamp}`, userId: person, app: "garage", expiresAt: new Date(Date.now() + 3_600_000) });
    const garages = await db
      .insert(schema.garage)
      .values([
        { code: `RA${stamp}`, name: "A Round Garage", status: "active" },
        { code: `RB${stamp}`, name: "B Round Garage", status: "active" },
        // Sorts first, but the person's staff record here is disabled: never reachable.
        { code: `RC${stamp}`, name: "0 Round Garage", status: "active" },
      ])
      .returning();
    [g.a, g.b, g.c] = garages.map((x) => x.id) as [string, string, string];
    const branches = await db
      .insert(schema.branch)
      .values([
        { garageId: g.a, code: "MAIN", name: "A Main", isPrimary: true },
        { garageId: g.b, code: "MAIN", name: "B Main", isPrimary: true },
        { garageId: g.b, code: "SEC", name: "B Second", isPrimary: false },
        { garageId: g.c, code: "MAIN", name: "C Main", isPrimary: true },
      ])
      .returning();
    [b.aMain, b.bMain, b.bSecond] = branches.map((x) => x.id) as [string, string, string];
    const roles = await db
      .insert(schema.role)
      .values([
        { garageId: g.a, key: "garage_admin", name: "Garage Admin", permissions: { job_sheets: ["view"] } },
        { garageId: g.b, key: "service_advisor", name: "Service Advisor", permissions: { payments: ["view"] } },
        { garageId: g.c, key: "garage_admin", name: "Garage Admin", permissions: { job_sheets: ["view"] } },
      ])
      .returning();
    const staffRows = await db
      .insert(schema.staff)
      .values([
        { garageId: g.a, userId: person, roleId: roles[0]!.id, name: "Round A", phone: "+919811100201", employeeCode: "EMP-0201", status: "active" },
        { garageId: g.b, userId: person, roleId: roles[1]!.id, name: "Round B", phone: "+919811100202", employeeCode: "EMP-0202", status: "active" },
        { garageId: g.c, userId: person, roleId: roles[2]!.id, name: "Round C", phone: "+919811100203", employeeCode: "EMP-0203", status: "disabled" },
      ])
      .returning();
    // In B the person is assigned to the second branch only, as their home branch.
    await db.insert(schema.staffBranch).values({ staffId: staffRows[1]!.id, branchId: b.bSecond, isHome: true });

    // Garage A: plan with job cards, invoices and QC; invoices switched off by an override; QC on in the workflow.
    // Garage B: plan with payments only. Garage C: plan with everything (must never leak).
    const inserted = await db
      .insert(schema.plan)
      .values([
        { code: `round-a-${stamp}`, name: "Round A" },
        { code: `round-b-${stamp}`, name: "Round B" },
        { code: `round-c-${stamp}`, name: "Round C" },
      ])
      .returning();
    plans.push(...inserted.map((p) => p.id));
    await db.insert(schema.planModule).values([
      { planId: plans[0]!, moduleKey: "job_sheets" },
      { planId: plans[0]!, moduleKey: "invoices" },
      { planId: plans[0]!, moduleKey: "qc" },
      { planId: plans[1]!, moduleKey: "payments" },
      { planId: plans[2]!, moduleKey: "inventory" },
      { planId: plans[2]!, moduleKey: "payments" },
    ]);
    const period = { currentPeriodStart: new Date(), currentPeriodEnd: new Date(Date.now() + 30 * 86_400_000) };
    await db.insert(schema.garageSubscription).values([
      { garageId: g.a, planId: plans[0]!, status: "active", ...period },
      { garageId: g.b, planId: plans[1]!, status: "active", ...period },
      { garageId: g.c, planId: plans[2]!, status: "active", ...period },
    ]);
    await db.insert(schema.garageModuleOverride).values({ garageId: g.a, moduleKey: "invoices", enabled: false });
    await db.insert(schema.garageSetting).values({ garageId: g.a, key: "workflow", value: { check_in: false, inspections: false, qc: true } });
  });

  afterAll(async () => {
    const garageIds = [g.a, g.b, g.c];
    await db.delete(schema.garageSetting).where(inArray(schema.garageSetting.garageId, garageIds));
    await db.delete(schema.garageModuleOverride).where(inArray(schema.garageModuleOverride.garageId, garageIds));
    await db.delete(schema.garageSubscription).where(inArray(schema.garageSubscription.garageId, garageIds));
    await db.delete(schema.planModule).where(inArray(schema.planModule.planId, plans));
    await db.delete(schema.plan).where(inArray(schema.plan.id, plans));
    await db.delete(schema.session).where(inArray(schema.session.userId, [person]));
    await db.delete(schema.staff).where(inArray(schema.staff.garageId, garageIds));
    await db.delete(schema.role).where(inArray(schema.role.garageId, garageIds));
    await db.delete(schema.branch).where(inArray(schema.branch.garageId, garageIds));
    await db.delete(schema.garage).where(inArray(schema.garage.id, garageIds));
    await db.delete(schema.user).where(inArray(schema.user.id, [person]));
    await pool.end();
    if (originalSurface === undefined) delete process.env.APP_SURFACE;
    else process.env.APP_SURFACE = originalSurface;
  });

  it("with no preference, opens the first garage by name with that garage's branches and modules", async () => {
    const ctx = await contextFor();
    expect(ctx?.garage?.id).toBe(g.a);
    expect(ctx?.memberships.map((m) => m.garageId)).toEqual([g.a, g.b]);
    expect(ctx?.branches.map((x) => x.id)).toEqual([b.aMain]);
    expect(ctx?.seesAllBranches).toBe(true);
    const modules = ctx?.access?.modules ?? [];
    expect(modules).toEqual(expect.arrayContaining(["job_sheets", "qc", "dashboard"]));
    expect(modules).not.toContain("invoices"); // switched off by A's override
    expect(modules).not.toContain("payments"); // B's and C's plans, not A's
    expect(modules).not.toContain("inventory");
  });

  it("opens the preferred garage with its own branch assignments, home branch and modules", async () => {
    const ctx = await contextFor({ cv_garage: g.b });
    expect(ctx?.garage?.id).toBe(g.b);
    expect(ctx?.staff?.roleKey).toBe("service_advisor");
    expect(ctx?.branches.map((x) => x.id)).toEqual([b.bSecond]);
    expect(ctx?.branch?.id).toBe(b.bSecond);
    expect(ctx?.seesAllBranches).toBe(false);
    const modules = ctx?.access?.modules ?? [];
    expect(modules).toContain("payments");
    expect(modules).not.toContain("job_sheets");
    expect(modules).not.toContain("qc"); // B has no workflow setting: QC stays off
  });

  it("ignores a preferred garage where the person's staff record is disabled", async () => {
    const ctx = await contextFor({ cv_garage: g.c });
    expect(ctx?.garage?.id).toBe(g.a);
    expect(ctx?.branches.map((x) => x.id)).toEqual([b.aMain]);
    expect(ctx?.access?.modules).not.toContain("inventory");
  });

  it("treats a malformed garage cookie as no preference", async () => {
    const ctx = await contextFor({ cv_garage: "not-a-garage-id" });
    expect(ctx?.garage?.id).toBe(g.a);
  });

  it("treats a garage cookie that isn't a valid id as no preference, without a database error", async () => {
    for (const value of ["0".repeat(36), "-".repeat(36), g.b.toUpperCase()]) {
      const ctx = await contextFor({ cv_garage: value });
      expect(ctx?.garage?.id).toBe(g.a);
    }
  });

  it.each([
    ["no garage cookie", {}, "a"],
    ["a garage cookie", { cv_garage: "B" }, "b"],
  ] as const)("needs five statements and no second round with %s", async (_label, cookies, expected) => {
    const named = Object.fromEntries(Object.entries(cookies).map(([k, v]) => [k, v === "B" ? g.b : v]));
    // The DAL's pool is a separate Pool instance; this file's own pool isn't used while it runs.
    const spy = vi.spyOn(Pool.prototype, "query");
    try {
      const ctx = await contextFor(named);
      expect(ctx?.garage?.id).toBe(g[expected]);
      // Memberships, session row with user flags, staff record, branches, garage usage.
      expect(spy).toHaveBeenCalledTimes(5);
    } finally {
      spy.mockRestore();
    }
  });

  it("refuses a session whose row is gone", async () => {
    expect(await contextFor({}, `round-missing-${stamp}`)).toBeNull();
  });
});
