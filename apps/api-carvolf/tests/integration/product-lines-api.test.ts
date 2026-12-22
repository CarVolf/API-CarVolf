import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { and, eq } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "@bms-carvolf/database/schema";
import { MODULE_KEYS } from "@bms-carvolf/config/modules";

/*
 * Product lines through the mobile API: the real sign-in, session and routes against the test
 * database. A line that is off for the garage, or for the branch in X-CarVolf-Branch, answers 403
 * on every one of its routes. Rows are written straight to the tables: the web still refuses to
 * switch a line off (PRODUCT_LINES_REMOVABLE, BRANCH_LINES_ENABLED).
 */
const current = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock("next/headers", () => ({
  headers: async () => current.headers,
  cookies: async () => ({ get: () => undefined, getAll: () => [], has: () => false, set: () => undefined, delete: () => undefined }),
}));
vi.mock("next/cache", () => ({ cacheLife: () => undefined, cacheTag: () => undefined, updateTag: () => undefined, revalidateTag: () => undefined, revalidatePath: () => undefined }));
// Work left for after the response (customer emails) needs a request scope; there is none here.
vi.mock("next/server", async (importOriginal) => ({ ...(await importOriginal<typeof import("next/server")>()), after: () => undefined }));
vi.mock("@bms-carvolf/core/server/rate-limit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@bms-carvolf/core/server/rate-limit")>()),
  limitByIp: async () => ({ allowed: true }),
  limitByUser: async () => ({ allowed: true }),
}));

const url = process.env.TEST_DATABASE_URL;
const VARS = {
  APP_SURFACE: "api",
  CONSOLE_BETTER_AUTH_SECRET: "console-only-test-secret-not-the-garage-one-0000",
  CONSOLE_APP_URL: "http://localhost:3001",
  LINK_SIGNING_SECRET: "link-signing-test-secret-shared-by-both-0000000",
  MOBILE_API_ENABLED: "true",
};
const saved = Object.fromEntries(Object.keys(VARS).map((k) => [k, process.env[k]]));

type Handler = (request: Request, route: { params: Promise<Record<string, string>> }) => Promise<Response>;
type RouteFile = Partial<Record<"GET" | "POST" | "PATCH" | "DELETE", unknown>>;

/** Every garage route file, by its path under /api/v1. */
const FILES = import.meta.glob<RouteFile>("../../src/app/api/v1/**/route.ts");
const at = (path: string) => FILES[`../../src/app/api/v1/${path}/route.ts`]!;

const JOB_ROUTES = [
  ["GET", "job-cards"], ["POST", "job-cards"], ["GET", "job-cards/[id]"],
  ["POST", "job-cards/[id]/start"], ["POST", "job-cards/[id]/pause"], ["POST", "job-cards/[id]/resume"], ["POST", "job-cards/[id]/complete"],
  ["POST", "job-cards/[id]/requests"], ["POST", "job-cards/[id]/lines"], ["DELETE", "job-cards/[id]/lines/[lineId]"],
  ["PATCH", "job-cards/[id]/tasks/[taskId]"], ["POST", "job-cards/[id]/inspection-points"], ["DELETE", "job-cards/[id]/inspection-points/[pointId]"],
  ["GET", "options/job-card"], ["GET", "options/job-card-lines"], ["POST", "check-ins/vehicle-search"],
  ["GET", "estimates/open-jobs"], ["POST", "estimates"], ["GET", "options/estimate"],
  ["GET", "deliveries"], ["POST", "gate-passes/lookup"], ["POST", "gate-passes/verify-scan"], ["POST", "gate-passes/[id]/verify-otp"],
] as const;
const STOCK_ROUTES = [["GET", "parts"], ["POST", "parts"], ["DELETE", "parts/[id]"], ["POST", "parts/bulk-delete"]] as const;
/** Modules no line owns: open whichever lines are on. */
const SHARED_ROUTES = [
  ["GET", "me"], ["GET", "overview"], ["GET", "payments"], ["GET", "payments/outstanding"],
  ["GET", "vehicles"], ["POST", "vehicles/search"], ["GET", "vehicles/[id]"], ["PATCH", "vehicles/[id]"], ["POST", "vehicles/owner-search"],
  ["POST", "customer-vehicles"], ["GET", "options/customer-vehicle"],
  ["GET", "options/invoice"], ["POST", "invoices"], ["POST", "invoices/customer-search"], ["GET", "invoices/customers/[id]"],
] as const;
const AUTH_ROUTES = [["POST", "auth/sign-in"], ["POST", "auth/sign-out"]] as const;

describe.skipIf(!url)("product lines through the mobile API (integration)", () => {
  const pool = new Pool({ connectionString: url, max: 1 });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  const stamp = Date.now().toString().slice(-8);
  const email = `lines-api-${stamp}@example.test`;
  const password = `Lines-api-${stamp}`;
  let userId = "";
  let token = "";
  let garageId = "";
  let otherGarageId = "";
  let otherBranchId = "";
  let mainId = "";
  let shopId = "";
  let vehicleId = "";
  let otherWoId = "";

  async function call(method: string, path: string, opts: { branch?: string; id?: string; body?: unknown } = {}) {
    const h = new Headers({ "user-agent": "CarVolf/1.0 (Android)", "x-forwarded-for": "203.0.113.9", "x-carvolf-surface": "garage" });
    if (token) h.set("authorization", `Bearer ${token}`);
    if (opts.branch) h.set("x-carvolf-branch", opts.branch);
    const body = method === "POST" || method === "PATCH" ? JSON.stringify(opts.body ?? {}) : undefined;
    if (body) h.set("content-type", "application/json");
    current.headers = h;
    const handler = (await at(path)())[method as "GET"] as Handler;
    const id = opts.id ?? "0190a3f0-0000-7000-8000-000000000001";
    const res = await handler(new Request(`http://localhost:6003/api/v1/${path}`, { method, headers: h, body }), { params: Promise.resolve({ id, lineId: id, taskId: id, pointId: id }) });
    return { status: res.status, json: await res.json() };
  }
  const statuses = async (routes: readonly (readonly [string, string])[], branch?: string) => {
    const out: Record<string, number> = {};
    for (const [method, path] of routes) out[`${method} ${path}`] = (await call(method, path, { branch })).status;
    return out;
  };
  const all403 = (routes: readonly (readonly [string, string])[]) => Object.fromEntries(routes.map(([m, p]) => [`${m} ${p}`, 403]));
  const refused = (r: Record<string, number>) => Object.keys(r).filter((k) => r[k] === 403);
  const broken = (r: Record<string, number>) => Object.keys(r).filter((k) => r[k]! >= 500);

  const garageLines = async (keys: string[]) => {
    await db.delete(schema.garageProduct).where(eq(schema.garageProduct.garageId, garageId));
    if (keys.length) await db.insert(schema.garageProduct).values(keys.map((productKey) => ({ garageId, productKey })));
  };
  const narrowShop = async (keys: string[]) => {
    await db.delete(schema.branchProduct).where(eq(schema.branchProduct.garageId, garageId));
    if (keys.length) await db.insert(schema.branchProduct).values(keys.map((productKey) => ({ garageId, branchId: shopId, productKey })));
  };
  const createJobCard = (branch: string, extra: Record<string, unknown> = {}) =>
    call("POST", "job-cards", { branch, body: { vehicleId, odometerIn: "42100", complaint: "Brake noise", allowSecondOpenJob: true, ...extra } });

  beforeAll(async () => {
    Object.assign(process.env, VARS);
    const { authFor } = await import("@bms-carvolf/core/server/auth/auth");
    userId = (await authFor("garage").api.signUpEmail({ body: { email, password, name: "Neha Joshi" }, headers: new Headers() })).user.id;
    const garages = await db
      .insert(schema.garage)
      .values([
        { code: `LA${stamp}`, name: "Lines API Garage", status: "active" },
        { code: `LB${stamp}`, name: "Other Garage", status: "active" },
      ])
      .returning();
    [garageId, otherGarageId] = garages.map((g) => g.id) as [string, string];
    // Garage Features forces every module on: a line that is off must still win.
    await db.insert(schema.garageModuleOverride).values(MODULE_KEYS.map((moduleKey) => ({ garageId, moduleKey, enabled: true })));
    await db.insert(schema.garageSetting).values({ garageId, key: "workflow", value: { check_in: true, inspections: true, qc: true } });
    const branches = await db
      .insert(schema.branch)
      .values([
        { garageId, code: "MAIN", name: "Baner", isPrimary: true },
        { garageId, code: "SHOP", name: "Parts Shop" },
        { garageId: otherGarageId, code: "MAIN", name: "Other Main", isPrimary: true },
      ])
      .returning();
    [mainId, shopId, otherBranchId] = branches.map((b) => b.id) as [string, string, string];
    const permissions = Object.fromEntries(MODULE_KEYS.map((m) => [m, ["view", "create", "edit", "delete"]]));
    const [r] = await db.insert(schema.role).values({ garageId, key: "garage_admin", name: "Garage Admin", permissions }).returning();
    await db.insert(schema.staff).values({ garageId, userId, roleId: r!.id, name: "Neha Joshi", phone: "+919800000003", employeeCode: `EMP-${stamp}`, status: "active" });
    const customers = await db
      .insert(schema.customer)
      .values([garageId, otherGarageId].map((g) => ({ garageId: g, code: "CU-0001", name: "Ravi Sharma", phone: "+919829012345" })))
      .returning();
    const vehicles = await db
      .insert(schema.vehicle)
      .values(customers.map((c, i) => ({ garageId: c.garageId, customerId: c.id, make: "Maruti", model: "Swift VXi", registrationNo: `MH12LA100${i}`, registrationKey: `MH12LA100${i}`, qrToken: `qr-la-${i}-${stamp}` })))
      .returning();
    vehicleId = vehicles[0]!.id;
    const [j] = await db.insert(schema.job).values({ garageId: otherGarageId, branchId: otherBranchId, customerId: customers[1]!.id, vehicleId: vehicles[1]!.id, jobNumber: `LB${stamp}_1` }).returning();
    otherWoId = (await db.insert(schema.workOrder).values({ garageId: otherGarageId, jobId: j!.id, number: `JB-${stamp}` }).returning())[0]!.id;

    const signedIn = await call("POST", "auth/sign-in", { body: { email, password } });
    expect(signedIn.status, JSON.stringify(signedIn.json)).toBe(200);
    token = signedIn.json.data.token;
  });

  beforeEach(async () => {
    await garageLines([]);
    await narrowShop([]);
  });

  afterAll(async () => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    for (const g of [garageId, otherGarageId]) {
      if (!g) continue;
      await db.delete(schema.job).where(eq(schema.job.garageId, g));
      await db.delete(schema.staff).where(eq(schema.staff.garageId, g));
      await db.delete(schema.garage).where(eq(schema.garage.id, g));
    }
    if (userId) {
      await db.delete(schema.securityEvent).where(eq(schema.securityEvent.userId, userId));
      await db.delete(schema.user).where(eq(schema.user.id, userId));
    }
    await pool.end();
  });

  it("sorts every garage route into a line, shared or sign-in", async () => {
    const listed = [...JOB_ROUTES, ...STOCK_ROUTES, ...SHARED_ROUTES, ...AUTH_ROUTES].map(([m, p]) => `${m} ${p}`).sort();
    const served: string[] = [];
    for (const [file, load] of Object.entries(FILES)) {
      const path = file.replace("../../src/app/api/v1/", "").replace("/route.ts", "");
      const route = await load();
      for (const m of ["GET", "POST", "PATCH", "DELETE"] as const) if (route[m]) served.push(`${m} ${path}`);
    }
    expect(served.sort(), "Add a new route to the list of the line it belongs to").toEqual(listed);
  });

  it("refuses nothing to a garage with no stored lines, exactly as with both stored", async () => {
    const every = [...JOB_ROUTES, ...STOCK_ROUTES, ...SHARED_ROUTES];
    const none = await statuses(every);
    expect(refused(none)).toEqual([]);
    expect(broken(none)).toEqual([]);
    const me = (await call("GET", "me")).json.data;
    expect(me.garage.products).toEqual(["garage", "inventory"]);
    expect(me.branches.map((b: { products: string[] }) => b.products)).toEqual([["garage", "inventory"], ["garage", "inventory"]]);
    expect(me.access.modules).toEqual(expect.arrayContaining(["job_sheets", "check_in", "estimates", "delivery", "inventory"]));

    await garageLines(["garage", "inventory"]);
    expect(await statuses(every)).toEqual(none);
    expect((await call("GET", "me")).json.data).toEqual(me);
  });

  it("answers 403 on every job route of a garage without the Garage line, and keeps the rest", async () => {
    await garageLines(["inventory"]);
    expect(await statuses(JOB_ROUTES)).toEqual(all403(JOB_ROUTES));
    const rest = await statuses([...STOCK_ROUTES, ...SHARED_ROUTES]);
    expect(refused(rest)).toEqual([]);
    expect(broken(rest)).toEqual([]);

    const me = (await call("GET", "me")).json.data;
    expect(me.garage.products).toEqual(["inventory"]);
    for (const m of ["job_sheets", "check_in", "inspections", "estimates", "qc", "delivery", "completed", "rwr"]) expect(me.access.modules).not.toContain(m);
    expect(me.access.modules).toEqual(expect.arrayContaining(["inventory", "customers", "vehicles", "invoices", "payments"]));
    expect((await call("GET", "overview")).json.data).toMatchObject({ hasJobs: false, engineers: [], inventory: { tracked: false, value: null } });
  });

  it("answers 403 on every stock route of a garage without Inventory Management", async () => {
    await garageLines(["garage"]);
    expect(await statuses(STOCK_ROUTES)).toEqual(all403(STOCK_ROUTES));
    expect(refused(await statuses(JOB_ROUTES))).toEqual([]);
    expect((await call("GET", "overview")).json.data).toMatchObject({ hasJobs: true, inventory: null });
  });

  it("follows the lines of the branch in X-CarVolf-Branch", async () => {
    await narrowShop(["inventory"]);
    expect(await statuses(JOB_ROUTES, shopId)).toEqual(all403(JOB_ROUTES));
    expect(refused(await statuses([...STOCK_ROUTES, ...SHARED_ROUTES], shopId))).toEqual([]);
    expect(refused(await statuses(JOB_ROUTES, mainId))).toEqual([]);

    const me = (await call("GET", "me", { branch: shopId })).json.data;
    expect(me.branch.id).toBe(shopId);
    expect(me.garage.products).toEqual(["garage", "inventory"]);
    expect(Object.fromEntries(me.branches.map((b: { id: string; products: string[] }) => [b.id, b.products]))).toEqual({ [mainId]: ["garage", "inventory"], [shopId]: ["inventory"] });
    expect(me.access.modules).not.toContain("job_sheets");
    expect((await call("GET", "me", { branch: mainId })).json.data.access.modules).toContain("job_sheets");
  });

  it("creates a job card with or without productKey, and refuses a line the branch has no jobs for", async () => {
    const without = await createJobCard(mainId);
    expect(without.status, JSON.stringify(without.json)).toBe(201);
    const withKey = await createJobCard(mainId, { productKey: "garage" });
    expect(withKey.status, JSON.stringify(withKey.json)).toBe(201);
    const jobs = await db.select({ key: schema.job.productKey }).from(schema.job).where(eq(schema.job.garageId, garageId));
    expect(jobs.map((j) => j.key)).toEqual(["garage", "garage"]);
    const list = (await call("GET", "job-cards", { branch: mainId })).json.data;
    expect(list.rows.map((r: { productKey: string }) => r.productKey)).toEqual(["garage", "garage"]);

    const unknown = await createJobCard(mainId, { productKey: "tyres" });
    expect(unknown.status).toBe(422);
    expect(unknown.json.error.fieldErrors).toHaveProperty("productKey");
    for (const productKey of ["inventory", "body_shop"]) {
      const res = await createJobCard(mainId, { productKey });
      expect(res.status).toBe(409);
      expect(res.json.error.message).toMatch(/doesn't take .+ jobs/);
    }
    expect(await db.$count(schema.job, eq(schema.job.garageId, garageId))).toBe(2);
  });

  it("refuses changes to a job at a branch that dropped its line, even from another branch", async () => {
    const created = await createJobCard(shopId);
    const id = created.json.data.id as string;
    const card = () => db.select({ status: schema.workOrder.status }).from(schema.workOrder).where(and(eq(schema.workOrder.id, id), eq(schema.workOrder.garageId, garageId)));
    const [visit] = await db.select({ jobId: schema.workOrder.jobId }).from(schema.workOrder).where(eq(schema.workOrder.id, id));
    await narrowShop(["inventory"]);

    // Switched to Baner, where job cards are on; the job is at the Parts Shop.
    const attempts = {
      start: await call("POST", "job-cards/[id]/start", { branch: mainId, id }),
      request: await call("POST", "job-cards/[id]/requests", { branch: mainId, id, body: { text: "AC not cooling" } }),
      line: await call("POST", "job-cards/[id]/lines", { branch: mainId, id, body: { kind: "labour", description: "Brake check", unitPrice: "300", taxRate: "1800" } }),
      estimate: await call("POST", "estimates", {
        branch: mainId,
        body: { jobId: visit!.jobId, services: [{ custom: true, garageServiceId: "", description: "Brake check", minutes: "", unitPrice: "300", taxRate: "1800" }] },
      }),
    };
    for (const [name, res] of Object.entries(attempts)) {
      expect(res.status, `${name}: ${JSON.stringify(res.json)}`).toBe(409);
      expect(res.json.error.message, name).toMatch(/doesn't use the job's product line/);
    }
    expect(await card()).toEqual([{ status: "received" }]);

    await narrowShop([]);
    expect((await call("POST", "job-cards/[id]/start", { branch: mainId, id })).status).toBe(200);
  });

  it("keeps garages apart: another garage's lines, branch and job cards never count", async () => {
    await db.insert(schema.garageProduct).values({ garageId: otherGarageId, productKey: "inventory" }).onConflictDoNothing();
    await db.insert(schema.branchProduct).values({ garageId: otherGarageId, branchId: otherBranchId, productKey: "inventory" }).onConflictDoNothing();
    const me = (await call("GET", "me", { branch: otherBranchId })).json.data;
    expect(me.branch.id).toBe(mainId); // not one of this person's branches: ignored
    expect(me.garage.products).toEqual(["garage", "inventory"]);
    expect(me.branches.map((b: { id: string }) => b.id)).not.toContain(otherBranchId);
    expect((await call("GET", "job-cards/[id]", { id: otherWoId })).status).toBe(404);
    expect((await call("POST", "job-cards/[id]/start", { id: otherWoId })).status).toBe(409);
    expect((await db.select({ status: schema.workOrder.status }).from(schema.workOrder).where(eq(schema.workOrder.id, otherWoId)))[0]!.status).toBe("received");
  });
});
