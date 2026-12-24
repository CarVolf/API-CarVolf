import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { and, eq } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "@bms-carvolf/database/schema";
import type { ServiceActor } from "@bms-carvolf/core/features/jobs/service";

/*
 * A part under warranty through the mobile API: the real sign-in, POST /job-cards/{id}/lines and
 * GET /job-cards/{id} against the test database. The rules themselves are in part-warranty.test.ts.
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
type Line = { description: string; availability: string | null; underWarranty: boolean };

describe.skipIf(!url)("parts under warranty through the mobile API (integration)", () => {
  const pool = new Pool({ connectionString: url, max: 1 });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  const stamp = Date.now().toString().slice(-8);
  const email = `warranty-api-${stamp}@example.test`;
  const password = `Warranty-api-${stamp}`;
  let userId = "";
  let garageId = "";
  let token = "";
  let woId = "";
  let jobId = "";
  let pads = "";
  const routes = {} as Record<"signIn" | "addLine" | "jobCard", Handler>;

  async function send(handler: Handler, path: string, body?: unknown) {
    const h = new Headers({ "user-agent": "CarVolf/1.0 (Android)", "x-forwarded-for": "203.0.113.9", "x-carvolf-surface": "garage" });
    if (token) h.set("authorization", `Bearer ${token}`);
    if (body !== undefined) h.set("content-type", "application/json");
    current.headers = h;
    const request = new Request(`http://localhost:6003${path}`, { method: body === undefined ? "GET" : "POST", headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
    const res = await handler(request, { params: Promise.resolve({ id: woId }) });
    return { status: res.status, json: await res.json() };
  }
  const addLine = (body: unknown) => send(routes.addLine, `/api/v1/job-cards/${woId}/lines`, body);
  const savedLine = async (description: string) => (await db.select().from(schema.workOrderLine).where(and(eq(schema.workOrderLine.workOrderId, woId), eq(schema.workOrderLine.description, description))))[0];

  beforeAll(async () => {
    Object.assign(process.env, VARS);
    const { authFor } = await import("@bms-carvolf/core/server/auth/auth");
    const { checkInVehicle } = await import("@bms-carvolf/core/features/jobs/service");
    const { createWorkOrder } = await import("@bms-carvolf/core/features/job-sheets/service");
    const { adjustStock } = await import("@bms-carvolf/core/server/inventory/stock");
    routes.signIn = (await import("@/app/api/v1/auth/sign-in/route")).POST as Handler;
    routes.addLine = (await import("@/app/api/v1/job-cards/[id]/lines/route")).POST as Handler;
    routes.jobCard = (await import("@/app/api/v1/job-cards/[id]/route")).GET as Handler;

    userId = (await authFor("garage").api.signUpEmail({ body: { email, password, name: "Neha Joshi" }, headers: new Headers() })).user.id;
    const [g] = await db.insert(schema.garage).values({ code: `WA${stamp}`, name: "Warranty API Garage", status: "active" }).returning();
    garageId = g!.id;
    await db.insert(schema.garageSetting).values({ garageId, key: "inventory", value: { trackQuantity: true } });
    await db.insert(schema.garageModuleOverride).values({ garageId, moduleKey: "job_sheets", enabled: true });
    const [b] = await db.insert(schema.branch).values({ garageId, code: "MAIN", name: "Baner", isPrimary: true }).returning();
    const [r] = await db.insert(schema.role).values({ garageId, key: "service_advisor", name: "Service Advisor", permissions: { job_sheets: ["view", "create", "edit"] } }).returning();
    const [s] = await db.insert(schema.staff).values({ garageId, userId, roleId: r!.id, name: "Neha Joshi", phone: "+919800000002", employeeCode: `EMP-${stamp}`, status: "active" }).returning();
    const [c] = await db.insert(schema.customer).values({ garageId, code: "CU-0001", name: "Ravi Sharma", phone: "+919829012345" }).returning();
    const [v] = await db.insert(schema.vehicle).values({ garageId, customerId: c!.id, make: "Maruti", model: "Swift VXi", registrationNo: "MH12WA1000", registrationKey: "MH12WA1000", qrToken: `qr-wa-${stamp}` }).returning();
    const [p] = await db.insert(schema.part).values({ garageId, partNumber: "BP-SW", name: "Brake pads — front", unit: "set", sellingPrice: 1450_00, purchasePrice: 900_00, taxRate: 1800 }).returning();
    pads = p!.id;
    const ctx = {
      user: { id: userId, name: "Neha Joshi", email },
      garage: { id: garageId, name: g!.name, code: g!.code, status: "active" },
      staff: { id: s!.id, name: "Neha Joshi", roleKey: "service_advisor", roleName: "Service Advisor" },
      branches: [{ id: b!.id, name: "Baner", code: "MAIN", isPrimary: true }],
    } as unknown as ServiceActor;
    await db.transaction((tx) => adjustStock(tx, { garageId, branchId: b!.id, partId: pads, userId }, { quantity: "5", reason: "opening" }));
    jobId = (await db.transaction((tx) => checkInVehicle(tx, ctx, { branchId: b!.id, customerId: c!.id, vehicleId: v!.id, source: "walk_in", complaint: "Brake noise", odometerIn: 42100 }))).id;
    woId = (await db.transaction((tx) => createWorkOrder(tx, ctx, { jobId, source: "manual", tasks: [], lines: [] }))).id;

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
    if (userId) {
      await db.delete(schema.securityEvent).where(eq(schema.securityEvent.userId, userId));
      await db.delete(schema.user).where(eq(schema.user.id, userId));
    }
    await pool.end();
  });

  it("saves a part sent with underWarranty at ₹0, reserves it, and says so on the timeline", async () => {
    const res = await addLine({ kind: "part", partId: pads, quantity: "1", unitPrice: "1450", discount: "50", underWarranty: true });
    expect(res.status, JSON.stringify(res.json)).toBe(200);
    expect(await savedLine("Brake pads — front")).toMatchObject({ underWarranty: true, unitPrice: 0, discount: 0, total: 0, availability: "reserved" });
    const events = await db.select({ message: schema.jobEvent.message }).from(schema.jobEvent).where(and(eq(schema.jobEvent.jobId, jobId), eq(schema.jobEvent.type, "line_added")));
    expect(events.map((e) => e.message)).toEqual(["Added Brake pads — front × 1 under warranty"]);
  });

  it("charges a part from a client that doesn't send the flag", async () => {
    const res = await addLine({ kind: "part", partId: "", description: "Wiper blade", quantity: "1", unitPrice: "350", taxRate: "1800" });
    expect(res.status, JSON.stringify(res.json)).toBe(200);
    expect(await savedLine("Wiper blade")).toMatchObject({ underWarranty: false, unitPrice: 350_00, total: 413_00 });
  });

  it("refuses a flag that isn't true or false", async () => {
    expect((await addLine({ kind: "part", partId: pads, quantity: "1", unitPrice: "0", underWarranty: "yes" })).status).toBe(422);
  });

  it("returns the flag on each line of the job card, and still no prices", async () => {
    const res = await send(routes.jobCard, `/api/v1/job-cards/${woId}`);
    expect(res.status, JSON.stringify(res.json)).toBe(200);
    expect((res.json.data.lines as Line[]).map((l) => [l.description, l.underWarranty])).toEqual([["Brake pads — front", true], ["Wiper blade", false]]);
    expect(JSON.stringify(res.json.data)).not.toContain("unitPrice");
  });
});
