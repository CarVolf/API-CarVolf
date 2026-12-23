import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { and, asc, eq } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "@bms-carvolf/database/schema";
import { MODULE_KEYS } from "@bms-carvolf/config/modules";
import type { ServiceActor } from "@bms-carvolf/core/features/jobs/service";

/*
 * Average cost and batches through the mobile API: the real sign-in and routes against the test
 * database, with both locks open and then closed. A phone sends nothing about batches and must
 * leave the same stock, cost and batches as the web's own service. The rules themselves are in
 * stock-cost.test.ts, stock-batches.test.ts and batch-screens.test.ts.
 */
const lock = vi.hoisted(() => ({ open: true }));
vi.mock("@bms-carvolf/config/inventory", () => ({
  get STOCK_COST_ENABLED() {
    return lock.open;
  },
  get BATCHES_ENABLED() {
    return lock.open;
  },
}));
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
const FILES = import.meta.glob<Record<string, unknown>>("../../src/app/api/v1/**/route.ts");

describe.skipIf(!url)("stock rules through the mobile API (integration)", () => {
  const pool = new Pool({ connectionString: url, max: 1 });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  const stamp = Date.now().toString().slice(-8);
  const email = `stock-api-${stamp}@example.test`;
  const password = `Stock-api-${stamp}`;
  let userId = "";
  let token = "";
  let garageId = "";
  let branchId = "";
  let customerId = "";
  let stateId = "";
  let actor: ServiceActor;
  let seq = 0;
  /** A date some days from today, in India. */
  const day = (n: number) => new Date(Date.now() + 5.5 * 36e5 + n * 864e5).toISOString().slice(0, 10);

  async function call(method: "GET" | "POST", path: string, opts: { id?: string; query?: string; body?: unknown } = {}) {
    const h = new Headers({ "user-agent": "CarVolf/1.0 (Android)", "x-forwarded-for": "203.0.113.9", "x-carvolf-surface": "garage" });
    if (token) h.set("authorization", `Bearer ${token}`);
    const body = method === "POST" ? JSON.stringify(opts.body ?? {}) : undefined;
    if (body) h.set("content-type", "application/json");
    current.headers = h;
    const handler = (await FILES[`../../src/app/api/v1/${path}/route.ts`]!())[method] as Handler;
    const res = await handler(new Request(`http://localhost:6003/api/v1/${path}${opts.query ?? ""}`, { method, headers: h, body }), { params: Promise.resolve({ id: opts.id ?? "" }) });
    return { status: res.status, json: await res.json() };
  }

  /** POST /parts with the fields today's app sends, and any others given. */
  const addPart = (extra: Record<string, unknown> = {}) => {
    const n = ++seq;
    return call("POST", "parts", {
      body: { name: `Coating ${n}`, partNumber: `SR-${stamp}-${n}`, type: "part", isUniversal: true, modelIds: [], unit: "can", taxRate: "1800", purchasePrice: "100", sellingPrice: "250", openingStock: "2", ...extra },
    });
  };
  const newPart = async (extra: Record<string, unknown> = {}): Promise<string> => {
    const r = await addPart(extra);
    expect(r.status, JSON.stringify(r.json)).toBe(201);
    return r.json.data.id;
  };
  /** Goods in through the shared stock code, as Part In on the web receives them. */
  const receive = async (partId: string, quantity: string, unitCost: number, batch?: { batchNo: string | null; expiresOn: string | null }) => {
    const { adjustStock } = await import("@bms-carvolf/core/server/inventory/stock");
    await db.transaction((tx) => adjustStock(tx, { garageId, branchId, partId, userId }, { quantity, reason: "purchase_receipt", unitCost, batch }));
  };
  /** A started job card. Its part goes on through the route, with nothing about batches. */
  async function card(partId: string, quantity: string): Promise<string> {
    const { checkInVehicle } = await import("@bms-carvolf/core/features/jobs/service");
    const { createWorkOrder } = await import("@bms-carvolf/core/features/job-sheets/service");
    const n = ++seq;
    const [v] = await db.insert(schema.vehicle).values({ garageId, customerId, make: "Maruti", model: "Swift VXi", registrationNo: `MH12SR${n}`, registrationKey: `MH12SR${stamp}${n}`, qrToken: `qr-sr-${stamp}-${n}` }).returning();
    const j = await db.transaction((tx) => checkInVehicle(tx, actor, { branchId, customerId, vehicleId: v!.id, source: "walk_in", complaint: "", odometerIn: 42100 }));
    const { id } = await db.transaction((tx) => createWorkOrder(tx, actor, { jobId: j.id, source: "manual", tasks: [], lines: [] }));
    expect((await call("POST", "job-cards/[id]/lines", { id, body: { kind: "part", partId, quantity, unitPrice: "250" } })).status).toBe(200);
    expect((await call("POST", "job-cards/[id]/start", { id })).status).toBe(200);
    return id;
  }
  const complete = (id: string) => call("POST", "job-cards/[id]/complete", { id });
  const jobCard = async (id: string) => (await call("GET", "job-cards/[id]", { id })).json.data;

  const level = async (partId: string) => {
    const [l] = await db.select().from(schema.stockLevel).where(and(eq(schema.stockLevel.partId, partId), eq(schema.stockLevel.branchId, branchId)));
    return { onHand: Number(l!.onHand), reserved: Number(l!.reserved), value: l!.value, unitCost: l!.unitCost };
  };
  const batches = async (partId: string) => (await db.select().from(schema.stockBatch).where(eq(schema.stockBatch.partId, partId)).orderBy(asc(schema.stockBatch.batchNo))).map((b) => [b.batchNo, Number(b.onHand)]);
  /** Ledger rows out, with the batch each took from. */
  const out = async (partId: string, reason: "used_in_service" | "counter_sale" = "used_in_service") =>
    (
      await db
        .select({ m: schema.stockMovement, batchNo: schema.stockBatch.batchNo })
        .from(schema.stockMovement)
        .leftJoin(schema.stockBatch, eq(schema.stockBatch.id, schema.stockMovement.batchId))
        .where(and(eq(schema.stockMovement.partId, partId), eq(schema.stockMovement.reason, reason)))
        .orderBy(asc(schema.stockMovement.quantity))
    ).map(({ m, batchNo }) => ({ batchNo, quantity: Number(m.quantity), unitCost: m.unitCost, value: m.value, refType: m.refType }));

  beforeAll(async () => {
    Object.assign(process.env, VARS);
    const { authFor } = await import("@bms-carvolf/core/server/auth/auth");
    userId = (await authFor("garage").api.signUpEmail({ body: { email, password, name: "Neha Joshi" }, headers: new Headers() })).user.id;
    const [g] = await db.insert(schema.garage).values({ code: `SR${stamp}`, name: "Stock Rules Garage", status: "active" }).returning();
    garageId = g!.id;
    await db.insert(schema.garageSetting).values([
      { garageId, key: "inventory", value: { trackQuantity: true } },
      { garageId, key: "workflow", value: { check_in: true, inspections: true, qc: true } },
    ]);
    await db.insert(schema.garageModuleOverride).values(MODULE_KEYS.map((moduleKey) => ({ garageId, moduleKey, enabled: true })));
    const [b] = await db.insert(schema.branch).values({ garageId, code: "MAIN", name: "Baner", isPrimary: true }).returning();
    branchId = b!.id;
    const rights = Object.fromEntries(MODULE_KEYS.map((m) => [m, ["view", "create", "edit"]]));
    const [r] = await db.insert(schema.role).values({ garageId, key: "service_advisor", name: "Service Advisor", permissions: rights }).returning();
    const [s] = await db.insert(schema.staff).values({ garageId, userId, roleId: r!.id, name: "Neha Joshi", phone: "+919800000004", employeeCode: `EMP-${stamp}`, status: "active" }).returning();
    const [c] = await db.insert(schema.customer).values({ garageId, code: "CU-0001", name: "Ravi Sharma", phone: "+919829012345" }).returning();
    customerId = c!.id;
    const [st] = await db.insert(schema.state).values({ name: `Stock Rules State ${stamp}`, code: "ZX", gstCode: "95" }).returning();
    stateId = st!.id;
    actor = {
      user: { id: userId, name: "Neha Joshi", email },
      garage: { id: garageId, name: g!.name, code: g!.code, status: "active" },
      staff: { id: s!.id, name: "Neha Joshi", roleKey: "service_advisor", roleName: "Service Advisor" },
      branches: [{ id: branchId, name: "Baner", code: "MAIN", isPrimary: true, products: ["garage", "inventory"] }],
    } as unknown as ServiceActor;
    const signedIn = await call("POST", "auth/sign-in", { body: { email, password } });
    expect(signedIn.status, JSON.stringify(signedIn.json)).toBe(200);
    token = signedIn.json.data.token;
  });
  beforeEach(() => {
    lock.open = true;
  });
  afterAll(async () => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    if (garageId) {
      for (const t of [schema.purchaseOrder, schema.invoice, schema.stockMovement, schema.workOrder, schema.job, schema.vehicle, schema.customer, schema.staff] as const) await db.delete(t).where(eq(t.garageId, garageId));
      await db.delete(schema.garage).where(eq(schema.garage.id, garageId));
    }
    if (stateId) await db.delete(schema.state).where(eq(schema.state.id, stateId));
    if (userId) {
      await db.delete(schema.securityEvent).where(eq(schema.securityEvent.userId, userId));
      await db.delete(schema.user).where(eq(schema.user.id, userId));
    }
    await pool.end();
  });

  describe("with average cost and batches on", () => {
    /** 2 at ₹100 from the Add Part form, then 3 at ₹160 expiring first and 1 at ₹120: 6 worth ₹800. */
    async function stocked() {
      const partId = await newPart({ trackBatches: true });
      await receive(partId, "3", 160_00, { batchNo: "EARLY", expiresOn: day(40) });
      await receive(partId, "1", 120_00, { batchNo: "LATE", expiresOn: day(300) });
      return partId;
    }

    it("finishes a job card with the batches and cost the web's service gives", async () => {
      const { completeWork } = await import("@bms-carvolf/core/features/job-sheets/workflow");
      const [phone, web] = [await stocked(), await stocked()];
      const [phoneCard, webCard] = [await card(phone, "4"), await card(web, "4")];
      const res = await complete(phoneCard);
      expect(res.status, JSON.stringify(res.json)).toBe(200);
      await db.transaction((tx) => completeWork(tx, actor, webCard, { qc: true }));

      const expected = [
        { batchNo: "EARLY", quantity: -3, unitCost: 133_33, value: -400_00, refType: "work_order_line" },
        { batchNo: "LATE", quantity: -1, unitCost: 133_33, value: -133_33, refType: "work_order_line" },
      ];
      expect(await out(phone)).toEqual(expected);
      expect(await out(web)).toEqual(expected);
      expect(await level(phone)).toEqual({ onHand: 2, reserved: 0, value: 266_67, unitCost: 133_33 });
      expect(await level(web)).toEqual(await level(phone));
      expect(await batches(phone)).toEqual([["EARLY", 0], ["LATE", 0], [null, 2]]);
      expect(await batches(web)).toEqual(await batches(phone));
    });

    it("shows a line's batches in the order they are used, then what it took", async () => {
      const partId = await stocked();
      const id = await card(partId, "4");
      const before = (await jobCard(id)).lines[0].batches;
      expect(before).toEqual({
        firstId: null,
        inStock: [
          { id: expect.any(String), batchNo: "EARLY", expiresOn: day(40), onHand: "3", expired: false, soon: false },
          { id: expect.any(String), batchNo: "LATE", expiresOn: day(300), onHand: "1", expired: false, soon: false },
          { id: expect.any(String), batchNo: null, expiresOn: null, onHand: "2", expired: false, soon: false },
        ],
        used: [],
      });
      expect((await complete(id)).status).toBe(200);
      const done = await jobCard(id);
      expect(done.lines[0].batches.used).toEqual([{ batchNo: "EARLY", expiresOn: day(40), quantity: "3" }, { batchNo: "LATE", expiresOn: day(300), quantity: "1" }]);
      // Still the workshop view: what stock cost stays on the web.
      expect(JSON.stringify(done)).not.toMatch(/unitCost|unitPrice|"value"/);
    });

    it("puts goods received without a batch in the unnumbered one", async () => {
      const partId = await newPart({ trackBatches: true });
      await receive(partId, "3", 100_00);
      expect(await batches(partId)).toEqual([[null, 5]]);
      const id = await card(partId, "1");
      expect((await complete(id)).status).toBe(200);
      expect(await batches(partId)).toEqual([[null, 4]]);
    });

    it("costs a part that keeps no batches, from a request that says nothing of them", async () => {
      const partId = await newPart();
      const id = await card(partId, "1");
      expect((await jobCard(id)).lines[0].batches).toBeNull();
      expect((await complete(id)).status).toBe(200);
      expect(await out(partId)).toEqual([{ batchNo: null, quantity: -1, unitCost: 100_00, value: -100_00, refType: "work_order_line" }]);
      expect(await batches(partId)).toEqual([]);
      expect(await level(partId)).toEqual({ onHand: 1, reserved: 0, value: 100_00, unitCost: 100_00 });
    });

    it("refuses Work Complete when only expired stock is left, and saves nothing", async () => {
      const partId = await newPart({ trackBatches: true, name: "Ceramic coating", openingStock: "" });
      await receive(partId, "2", 100_00, { batchNo: "OLD", expiresOn: day(-1) });
      const id = await card(partId, "1");
      const res = await complete(id);
      expect(res.status).toBe(409);
      expect(res.json).toEqual({ error: { code: "rejected", message: expect.stringMatching(/^Ceramic coating: only expired stock is left \(2 cans\)\. Someone with the Inventory settings right can allow it on the job card in the web app/) } });
      expect(await out(partId)).toEqual([]);
      expect(await level(partId)).toMatchObject({ onHand: 2, reserved: 1 });
      expect(await jobCard(id)).toMatchObject({ status: "in_progress", lines: [{ availability: "reserved", batches: { inStock: [{ batchNo: "OLD", expired: true }], used: [] } }] });

      // Fresh stock arrives: the same request goes through, and leaves the expired batch alone.
      await receive(partId, "1", 100_00, { batchNo: "NEW", expiresOn: day(200) });
      expect((await complete(id)).status).toBe(200);
      expect(await batches(partId)).toEqual([["NEW", 0], ["OLD", 2]]);
    });

    it("finds parts with a batch about to expire, without a new status", async () => {
      const partId = await newPart({ trackBatches: true, openingStock: "" });
      await receive(partId, "4", 100_00, { batchNo: "SOON", expiresOn: day(10) });
      const { rows } = (await call("GET", "parts", { query: "?stock=expiring&size=100" })).json.data;
      expect(rows.find((r: { id: string }) => r.id === partId)).toMatchObject({ status: "in_stock", available: expect.stringMatching(/^4/) });
    });

    const sale = (partId: string, quantity: string) => {
      const line = { kind: "part", garageServiceId: "", partId, description: "Ceramic coating", hsnSac: "", quantity, unit: "can", unitPrice: "250", discount: "", taxRate: "1800" };
      return call("POST", "invoices", { body: { customerId, placeOfSupplyStateId: stateId, lines: [line], intent: "issue" } });
    };
    it("sells over the counter from the earliest expiry, and refuses expired stock", async () => {
      const partId = await stocked();
      const res = await sale(partId, "2");
      expect(res.status, JSON.stringify(res.json)).toBe(201);
      expect(await out(partId, "counter_sale")).toEqual([{ batchNo: "EARLY", quantity: -2, unitCost: 133_33, value: -266_67, refType: "invoice" }]);

      const old = await newPart({ trackBatches: true, openingStock: "" });
      await receive(old, "2", 100_00, { batchNo: "OLD", expiresOn: day(-1) });
      const refused = await sale(old, "1");
      expect(refused.status).toBe(409);
      expect(refused.json.error).toMatchObject({ code: "rejected", message: expect.stringMatching(/^Coating \d+: only expired stock is left \(2 cans\)\. Receive fresh stock to sell it\.$/) });
      expect(await level(old)).toMatchObject({ onHand: 2 });
    });
  });

  describe("with both locked, as released", () => {
    beforeEach(() => {
      lock.open = false;
    });

    it("moves stock as before: no cost, no batch, even for a part marked as keeping them", async () => {
      const partId = await newPart();
      await db.update(schema.part).set({ trackBatches: true }).where(eq(schema.part.id, partId));
      await receive(partId, "1", 160_00);
      const id = await card(partId, "1");
      expect((await complete(id)).status).toBe(200);
      expect(await out(partId)).toEqual([{ batchNo: null, quantity: -1, unitCost: null, value: null, refType: "work_order_line" }]);
      expect(await level(partId)).toEqual({ onHand: 2, reserved: 0, value: null, unitCost: null });
      expect(await batches(partId)).toEqual([]);
    });

    it("answers a job card with the fields it had, and batches null", async () => {
      const id = await card(await newPart(), "1");
      const [line] = (await jobCard(id)).lines;
      const { batches: added, ...before } = line;
      expect(added).toBeNull();
      expect(before).toEqual({ id: expect.any(String), kind: "part", description: expect.any(String), partNumber: expect.any(String), quantity: expect.any(String), unit: "can", availability: "reserved", underWarranty: false });
    });

    it("refuses to keep batches for a new part, and says why", async () => {
      const res = await addPart({ trackBatches: true });
      expect(res.status).toBe(409);
      expect(res.json.error).toEqual({ code: "rejected", message: "Batches aren't available yet." });
      expect((await call("GET", "parts", { query: "?stock=expiring" })).json.data).toMatchObject({ rows: [], total: 0 });
    });

    it("puts expired stock and all on the job card, as today", async () => {
      lock.open = true;
      const partId = await newPart({ trackBatches: true, openingStock: "" });
      await receive(partId, "2", 100_00, { batchNo: "OLD", expiresOn: day(-1) });
      lock.open = false;
      const id = await card(partId, "1");
      expect((await complete(id)).status).toBe(200);
      expect(await level(partId)).toMatchObject({ onHand: 1, value: null });
      // Reopened, the batches are put right by the next movement.
      lock.open = true;
      await receive(partId, "1", 100_00, { batchNo: "NEW", expiresOn: day(200) });
      expect(await batches(partId)).toEqual([["NEW", 1], ["OLD", 1]]);
    });
  });
});
