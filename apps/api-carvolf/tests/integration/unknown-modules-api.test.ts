import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { asc, eq } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "@bms-carvolf/database/schema";
import { MODULE_KEYS } from "@bms-carvolf/config/modules";

/*
 * Supplier Bills and Insurance Claims are modules of the web app that this API doesn't know. Its
 * migrations put them in plans, overrides and roles, in the database both share. Every route that
 * reads those must ignore them, and every route that writes a plan, an override or a garage must leave
 * them as they are.
 */
const current = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock("next/headers", () => ({
  headers: async () => current.headers,
  cookies: async () => ({ get: () => undefined, getAll: () => [], has: () => false, set: () => undefined, delete: () => undefined }),
}));
vi.mock("next/cache", () => ({ cacheLife: () => undefined, cacheTag: () => undefined, updateTag: () => undefined, revalidateTag: () => undefined, revalidatePath: () => undefined }));
vi.mock("next/server", async (importOriginal) => ({ ...(await importOriginal<typeof import("next/server")>()), after: () => undefined }));
vi.mock("@bms-carvolf/core/server/rate-limit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@bms-carvolf/core/server/rate-limit")>()),
  limitByIp: async () => ({ allowed: true }),
  limitByUser: async () => ({ allowed: true }),
}));
// The garage routes use the real session; the console's needs two-step sign-in (console-api-auth.test.ts), so a Super Admin is given here.
const admin = vi.hoisted(() => ({ ctx: null as unknown }));
vi.mock("@bms-carvolf/core/server/auth/session", async (importOriginal) => {
  const real = await importOriginal<typeof import("@bms-carvolf/core/server/auth/session")>();
  return {
    ...real,
    getContext: async () => admin.ctx ?? real.getContext(),
    assertPlatform: async (...args: Parameters<typeof real.assertPlatform>) => admin.ctx ?? real.assertPlatform(...args),
    requirePlatform: async (...args: Parameters<typeof real.requirePlatform>) => admin.ctx ?? real.requirePlatform(...args),
  };
});

const url = process.env.TEST_DATABASE_URL;
const VARS = {
  APP_SURFACE: "api",
  CONSOLE_BETTER_AUTH_SECRET: "console-only-test-secret-not-the-garage-one-0000",
  CONSOLE_APP_URL: "http://localhost:3001",
  LINK_SIGNING_SECRET: "link-signing-test-secret-shared-by-both-0000000",
  MOBILE_API_ENABLED: "true",
  CONSOLE_API_ENABLED: "true",
};
const saved = Object.fromEntries(Object.keys(VARS).map((k) => [k, process.env[k]]));
const NEW = ["claims", "supplier_bills"];

type Handler = (request: Request, route: { params: Promise<Record<string, string>> }) => Promise<Response>;
const FILES = import.meta.glob<Record<string, unknown>>(["../../src/app/api/v1/{me,auth/sign-in}/route.ts", "../../src/app/api/console/v1/**/route.ts"]);

describe.skipIf(!url)("modules this API doesn't know (integration)", () => {
  const pool = new Pool({ connectionString: url, max: 1 });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  const stamp = Date.now().toString().slice(-8);
  const email = `unknown-modules-${stamp}@example.test`;
  const password = `Unknown-modules-${stamp}`;
  const code = `um_${stamp}`;
  let userId = "";
  let token = "";
  let garageId = "";
  let planId = "";
  /** The last answer's message, which the app shows. */
  let message: string | undefined;

  async function call(surface: "garage" | "console", method: "GET" | "POST" | "PUT" | "PATCH", path: string, opts: { id?: string; body?: unknown } = {}) {
    const h = new Headers({ "user-agent": "CarVolf/1.0 (Android)", "x-forwarded-for": "203.0.113.9", "x-carvolf-surface": surface, authorization: `Bearer ${token || "t.s"}`, "content-type": "application/json" });
    if (path === "auth/sign-in") h.delete("authorization");
    current.headers = h;
    const base = surface === "console" ? "console/v1" : "v1";
    const handler = (await FILES[`../../src/app/api/${base}/${path}/route.ts`]!())[method] as Handler;
    const res = await handler(new Request(`http://localhost:6003/api/${base}/${path.replace("[id]", opts.id ?? "")}`, { method, headers: h, body: method === "GET" ? undefined : JSON.stringify(opts.body ?? {}) }), { params: Promise.resolve({ id: opts.id ?? "" }) });
    const json = await res.json();
    expect(res.status, `${method} ${path} ${JSON.stringify(json)}`).toBeLessThan(300);
    message = json.message;
    return json.data;
  }
  /** What the web app stored for the new modules: the plan's, the garage's overrides and the role's rights. */
  const stored = async () => ({
    plan: (await db.select({ k: schema.planModule.moduleKey }).from(schema.planModule).where(eq(schema.planModule.planId, planId)).orderBy(asc(schema.planModule.moduleKey))).map((r) => r.k).filter((k) => NEW.includes(k)),
    overrides: (await db.select().from(schema.garageModuleOverride).where(eq(schema.garageModuleOverride.garageId, garageId)).orderBy(asc(schema.garageModuleOverride.moduleKey))).filter((o) => NEW.includes(o.moduleKey)).map((o) => [o.moduleKey, o.enabled]),
    role: (await db.select({ p: schema.role.permissions }).from(schema.role).where(eq(schema.role.garageId, garageId)))[0]!.p,
  });

  beforeAll(async () => {
    Object.assign(process.env, VARS);
    const { authFor } = await import("@bms-carvolf/core/server/auth/auth");
    userId = (await authFor("garage").api.signUpEmail({ body: { email, password, name: "Neha Joshi" }, headers: new Headers() })).user.id;
    planId = (await db.insert(schema.plan).values({ code, name: `Unknown Modules ${stamp}` }).returning())[0]!.id;
    await db.insert(schema.planModule).values([...MODULE_KEYS, ...NEW].map((moduleKey) => ({ planId, moduleKey })));
    garageId = (await db.insert(schema.garage).values({ code: `UM${stamp}`, name: "New Modules Garage", status: "active" }).returning())[0]!.id;
    await db.insert(schema.garageSubscription).values({ garageId, planId, status: "active", currentPeriodStart: new Date(), currentPeriodEnd: new Date(Date.now() + 30 * 864e5) });
    await db.insert(schema.garageModuleOverride).values(NEW.map((moduleKey) => ({ garageId, moduleKey, enabled: moduleKey === "claims" })));
    await db.insert(schema.branch).values({ garageId, code: "MAIN", name: "Baner", isPrimary: true });
    const permissions = { dashboard: ["view"], inventory: ["view"], supplier_bills: ["view", "edit"], claims: ["view"] } as never;
    const [r] = await db.insert(schema.role).values({ garageId, key: "garage_admin", name: "Garage Admin", permissions }).returning();
    await db.insert(schema.staff).values({ garageId, userId, roleId: r!.id, name: "Neha Joshi", phone: "+919800000006", employeeCode: `EMP-${stamp}`, status: "active" });
  });
  afterAll(async () => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    if (garageId) {
      await db.delete(schema.staff).where(eq(schema.staff.garageId, garageId));
      await db.delete(schema.garage).where(eq(schema.garage.id, garageId));
    }
    if (planId) await db.delete(schema.plan).where(eq(schema.plan.id, planId));
    if (userId) {
      await db.delete(schema.activityLog).where(eq(schema.activityLog.actorId, userId));
      await db.delete(schema.securityEvent).where(eq(schema.securityEvent.userId, userId));
      await db.delete(schema.user).where(eq(schema.user.id, userId));
    }
    await pool.end();
  });

  it("leaves them out of what a phone is told", async () => {
    token = (await call("garage", "POST", "auth/sign-in", { body: { email, password } })).token;
    const me = await call("garage", "GET", "me");
    expect(me.access.permissions).toEqual({ dashboard: ["view"], inventory: ["view"] });
    expect(me.access.modules).toContain("inventory");
    for (const k of NEW) expect(me.access.modules).not.toContain(k);
  });

  it("reads and saves a plan, a garage's features and a garage without dropping them", async () => {
    const before = await stored();
    expect(before).toMatchObject({ plan: NEW, overrides: [["claims", true], ["supplier_bills", false]], role: { supplier_bills: ["view", "edit"], claims: ["view"] } });
    admin.ctx = { user: { id: userId, name: "Neha Joshi", email }, platform: { role: "super_admin", areas: [] } };
    try {
      expect((await call("console", "GET", "plans")).plans.map((p: { id: string }) => p.id)).toContain(planId);
      await call("console", "GET", "features");
      const shown = (await call("console", "GET", "features/garages/[id]", { id: garageId })).modules.map((m: { key: string }) => m.key);
      for (const k of NEW) expect(shown).not.toContain(k);
      await call("console", "GET", "garages/[id]", { id: garageId });

      const plan = { code, name: `Unknown Modules ${stamp} B`, description: "", priceMonthly: "2999", priceYearly: "2490", maxBranches: "3", maxStaff: "", maxVehiclesPerMonth: "", trialDays: "14", sortOrder: "9", isPopular: false, isPublic: false, isActive: true };
      await call("console", "PUT", "plans/[id]", { id: planId, body: plan });
      expect((await db.select().from(schema.plan).where(eq(schema.plan.id, planId)))[0]).toMatchObject({ priceMonthly: 2999_00 }); // it did save
      for (const target of ["off", "plan"]) await call("console", "POST", "features/garages/[id]", { id: garageId, body: { moduleKeys: ["inventory"], target, reason: "Stock kept elsewhere" } });
    } finally {
      admin.ctx = null;
    }
    expect(await stored()).toEqual(before);
  });

  it("keeps an admin's Insurers access, which the Console app can't show, and says so", async () => {
    const [bossRole] = await db.insert(schema.platformRole).values({ name: `Claims Desk ${stamp}`, areas: ["insurers", "plans"] as never }).returning();
    const adminUserId = `um-admin-${stamp}`;
    await db.insert(schema.user).values({ id: adminUserId, name: "Asha Rao", email: `${adminUserId}@example.test` });
    const [a] = await db.insert(schema.platformAdmin).values({ userId: adminUserId, role: "admin", status: "active", areas: ["garages", "insurers"] as never }).returning();
    const areas = async () => (await db.select().from(schema.platformAdmin).where(eq(schema.platformAdmin.id, a!.id)))[0]!.areas;
    // What the app sends: only the boxes it has.
    const save = (body: Record<string, unknown>) => call("console", "PATCH", "admins/[id]", { id: a!.id, body: { role: "admin", platformRoleId: "", areas: [], ...body } });
    admin.ctx = { user: { id: userId, name: "Neha Joshi", email }, platform: { role: "super_admin", areas: [] } };
    try {
      await save({ areas: ["plans", "approvals"] });
      expect(await areas()).toEqual(["approvals", "insurers", "plans"]); // garages was unticked
      expect(message).toBe("Admin updated. They still have insurers access, which is changed on the web.");
      // A console role brings its own areas; leaving the role gives them up.
      await save({ platformRoleId: bossRole!.id });
      expect(await areas()).toEqual(["insurers", "plans"]);
      await save({ areas: ["plans"] });
      expect(await areas()).toEqual(["plans"]);
      expect(message).toBe("Admin updated.");
      await db.update(schema.platformAdmin).set({ areas: ["insurers", "plans"] as never }).where(eq(schema.platformAdmin.id, a!.id));
      await save({ role: "super_admin" });
      expect(await areas()).toEqual([]);
    } finally {
      admin.ctx = null;
      await db.delete(schema.platformAdmin).where(eq(schema.platformAdmin.id, a!.id));
      await db.delete(schema.platformRole).where(eq(schema.platformRole.id, bossRole!.id));
      await db.delete(schema.user).where(eq(schema.user.id, adminUserId));
    }
  });
});
