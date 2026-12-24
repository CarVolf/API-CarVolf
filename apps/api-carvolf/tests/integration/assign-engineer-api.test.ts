import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { and, asc, eq } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "@bms-carvolf/database/schema";
import type { ServiceActor } from "@bms-carvolf/core/features/jobs/service";

/*
 * Assign Engineer through the mobile API: the real sign-in, PUT /job-cards/{id}/engineer,
 * GET /options/job-card-engineers and GET /job-cards/{id} against the test database.
 */
const current = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock("next/headers", () => ({
  headers: async () => current.headers,
  cookies: async () => ({ get: () => undefined, getAll: () => [], has: () => false, set: () => undefined, delete: () => undefined }),
}));
vi.mock("next/cache", () => ({ cacheLife: () => undefined, cacheTag: () => undefined, updateTag: () => undefined, revalidateTag: () => undefined, revalidatePath: () => undefined }));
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

describe.skipIf(!url)("assign engineer through the mobile API (integration)", () => {
  const pool = new Pool({ connectionString: url, max: 1 });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  const stamp = Date.now().toString().slice(-8);
  const email = `engineer-api-${stamp}@example.test`;
  const password = `Engineer-api-${stamp}`;
  let userId = "";
  let garageId = "";
  let token = "";
  let woId = "";
  let jobId = "";
  let bayId = "";
  let imran = "";
  let left = "";
  let stranger = "";
  let otherGarage = "";
  const due = new Date("2027-01-02T10:00:00Z");
  const routes = {} as Record<"signIn" | "assign" | "engineers" | "jobCard", Handler>;

  async function send(handler: Handler, path: string, body?: unknown, method = body === undefined ? "GET" : "POST") {
    const h = new Headers({ "user-agent": "CarVolf/1.0 (Android)", "x-forwarded-for": "203.0.113.9", "x-carvolf-surface": "garage" });
    if (token) h.set("authorization", `Bearer ${token}`);
    if (body !== undefined) h.set("content-type", "application/json");
    current.headers = h;
    const request = new Request(`http://localhost:6003${path}`, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
    const res = await handler(request, { params: Promise.resolve({ id: woId }) });
    return { status: res.status, json: await res.json() };
  }
  const assign = (engineerStaffId: string) => send(routes.assign, `/api/v1/job-cards/${woId}/engineer`, { engineerStaffId }, "PUT");
  const row = async () => (await db.select().from(schema.workOrder).where(eq(schema.workOrder.id, woId)))[0]!;
  const events = async () =>
    (await db.select({ message: schema.jobEvent.message }).from(schema.jobEvent).where(and(eq(schema.jobEvent.jobId, jobId), eq(schema.jobEvent.type, "assigned"))).orderBy(asc(schema.jobEvent.createdAt))).map((e) => e.message);

  beforeAll(async () => {
    Object.assign(process.env, VARS);
    const { authFor } = await import("@bms-carvolf/core/server/auth/auth");
    const { checkInVehicle } = await import("@bms-carvolf/core/features/jobs/service");
    const { createWorkOrder } = await import("@bms-carvolf/core/features/job-sheets/service");
    routes.signIn = (await import("@/app/api/v1/auth/sign-in/route")).POST as Handler;
    routes.assign = (await import("@/app/api/v1/job-cards/[id]/engineer/route")).PUT as Handler;
    routes.engineers = (await import("@/app/api/v1/options/job-card-engineers/route")).GET as Handler;
    routes.jobCard = (await import("@/app/api/v1/job-cards/[id]/route")).GET as Handler;

    userId = (await authFor("garage").api.signUpEmail({ body: { email, password, name: "Neha Joshi" }, headers: new Headers() })).user.id;
    const [g] = await db.insert(schema.garage).values({ code: `EA${stamp}`, name: "Engineer API Garage", status: "active" }).returning();
    garageId = g!.id;
    await db.insert(schema.garageModuleOverride).values({ garageId, moduleKey: "job_sheets", enabled: true });
    const [b] = await db.insert(schema.branch).values({ garageId, code: "MAIN", name: "Baner", isPrimary: true }).returning();
    const [r] = await db.insert(schema.role).values({ garageId, key: "service_advisor", name: "Service Advisor", permissions: { job_sheets: ["view", "create", "edit"] } }).returning();
    const [s] = await db.insert(schema.staff).values({ garageId, userId, roleId: r!.id, name: "Neha Joshi", phone: "+919800000002", employeeCode: `EMP-${stamp}`, status: "active" }).returning();
    const [c] = await db.insert(schema.customer).values({ garageId, code: "CU-0001", name: "Ravi Sharma", phone: "+919829012345" }).returning();
    const [v] = await db.insert(schema.vehicle).values({ garageId, customerId: c!.id, make: "Maruti", model: "Swift VXi", registrationNo: "MH12EA1000", registrationKey: "MH12EA1000", qrToken: `qr-ea-${stamp}` }).returning();
    const person = async (garage: string, roleId: string, name: string, code: string, status: "active" | "disabled" = "active") =>
      (await db.insert(schema.staff).values({ garageId: garage, roleId, name, phone: "+919800000003", employeeCode: `${code}-${stamp}`, status }).returning())[0]!.id;
    imran = await person(garageId, r!.id, "Imran Shaikh", "IS");
    left = await person(garageId, r!.id, "Left Person", "LP", "disabled");
    const [og] = await db.insert(schema.garage).values({ code: `EB${stamp}`, name: "Other Garage", status: "active" }).returning();
    otherGarage = og!.id;
    const [or] = await db.insert(schema.role).values({ garageId: otherGarage, key: "technician", name: "Technician", permissions: {} }).returning();
    stranger = await person(otherGarage, or!.id, "Other Garage Person", "OG");
    bayId = (await db.insert(schema.bay).values({ garageId, branchId: b!.id, name: "Bay 2" }).returning())[0]!.id;
    const ctx = {
      user: { id: userId, name: "Neha Joshi", email },
      garage: { id: garageId, name: g!.name, code: g!.code, status: "active" },
      staff: { id: s!.id, name: "Neha Joshi", roleKey: "service_advisor", roleName: "Service Advisor" },
      branches: [{ id: b!.id, name: "Baner", code: "MAIN", isPrimary: true }],
    } as unknown as ServiceActor;
    jobId = (await db.transaction((tx) => checkInVehicle(tx, ctx, { branchId: b!.id, customerId: c!.id, vehicleId: v!.id, source: "walk_in", complaint: "Brake noise", odometerIn: 42100 }))).id;
    woId = (await db.transaction((tx) => createWorkOrder(tx, ctx, { jobId, source: "manual", tasks: [], lines: [] }))).id;
    // Set on the web: assigning from the app must leave both alone, even once the bay is retired.
    await db.update(schema.workOrder).set({ bayId, expectedDeliveryAt: due }).where(eq(schema.workOrder.id, woId));
    await db.update(schema.bay).set({ isActive: false }).where(eq(schema.bay.id, bayId));

    const signedIn = await send(routes.signIn, "/api/v1/auth/sign-in", { email, password });
    expect(signedIn.status, JSON.stringify(signedIn.json)).toBe(200);
    token = signedIn.json.data.token;
  });

  afterAll(async () => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    if (garageId) {
      await db.delete(schema.job).where(eq(schema.job.garageId, garageId));
      await db.delete(schema.stockMovement).where(eq(schema.stockMovement.garageId, garageId));
      await db.delete(schema.staff).where(eq(schema.staff.garageId, garageId));
      await db.delete(schema.purchaseOrder).where(eq(schema.purchaseOrder.garageId, garageId));
      await db.delete(schema.garage).where(eq(schema.garage.id, garageId));
    }
    if (otherGarage) {
      await db.delete(schema.staff).where(eq(schema.staff.garageId, otherGarage));
      await db.delete(schema.garage).where(eq(schema.garage.id, otherGarage));
    }
    if (userId) {
      await db.delete(schema.securityEvent).where(eq(schema.securityEvent.userId, userId));
      await db.delete(schema.user).where(eq(schema.user.id, userId));
    }
    await pool.end();
  });

  it("offers this garage's active staff only", async () => {
    const res = await send(routes.engineers, "/api/v1/options/job-card-engineers");
    expect(res.status, JSON.stringify(res.json)).toBe(200);
    expect((res.json.data.staff as { name: string }[]).map((s) => s.name)).toEqual(["Imran Shaikh", "Neha Joshi"]);
  });

  it("assigns the engineer and leaves the bay and expected delivery alone", async () => {
    const res = await assign(imran);
    expect(res.status, JSON.stringify(res.json)).toBe(200);
    expect(res.json.message).toMatch(/assigned to Imran Shaikh\.$/);
    expect(await row()).toMatchObject({ engineerStaffId: imran, bayId, expectedDeliveryAt: due });
    const card = await send(routes.jobCard, `/api/v1/job-cards/${woId}`);
    expect(card.json.data).toMatchObject({ engineer: "Imran Shaikh", engineerStaffId: imran, bay: "Bay 2", actions: { assign: true } });
  });

  it("writes the timeline once, not again for the same engineer", async () => {
    expect((await assign(imran)).status).toBe(200);
    expect(await events()).toEqual([expect.stringMatching(/: engineer Imran Shaikh$/)]);
  });

  it("refuses staff who left, another garage's staff and an unknown id, and keeps the engineer", async () => {
    expect((await assign(left)).status).toBe(409);
    expect((await assign(stranger)).status).toBe(409);
    expect((await assign("not-an-id")).status).toBe(422);
    expect((await row()).engineerStaffId).toBe(imran);
  });

  it("clears the engineer with an empty id", async () => {
    expect((await assign("")).status).toBe(200);
    expect(await row()).toMatchObject({ engineerStaffId: null, bayId, expectedDeliveryAt: due });
  });

  it("refuses a delivered job card", async () => {
    await db.update(schema.workOrder).set({ status: "delivered" }).where(eq(schema.workOrder.id, woId));
    expect((await assign(imran)).status).toBe(409);
    expect((await row()).engineerStaffId).toBeNull();
  });
});
