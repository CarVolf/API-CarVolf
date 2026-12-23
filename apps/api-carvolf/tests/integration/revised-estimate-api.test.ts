import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { and, asc, eq } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "@bms-carvolf/database/schema";
import { MODULE_KEYS } from "@bms-carvolf/config/modules";
import { PRODUCTS } from "@bms-carvolf/config/products";
import type { ServiceActor } from "@bms-carvolf/core/features/jobs/service";
import type { EstimateInput } from "@bms-carvolf/core/features/estimates/schemas";

/*
 * An estimate made on a phone and the job card it opens: revised after someone added work by hand,
 * and held while an insurer decides. The real sign-in and routes against the test database.
 *
 * No /api/v1 route approves or revises an estimate. Those run here through the action the web uses,
 * and the phone's routes add the line, finish the card and read the result. This API has no claim
 * screens, so a claim and the insurer's answer are written straight to the database.
 *
 * Body Shop isn't released: its flag is switched on inside this file only.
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
  limitAll: async () => ({ allowed: true }),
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

const bodyShop = PRODUCTS.find((p) => p.key === "body_shop") as { released: boolean };
const wasReleased = bodyShop.released;

describe.skipIf(!url)("an estimate and its job card through the mobile API (integration)", () => {
  const pool = new Pool({ connectionString: url, max: 1 });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  const stamp = Date.now().toString().slice(-8);
  const email = `revised-${stamp}@example.test`;
  const password = `Revised-${stamp}`;
  let userId = "";
  let garageId = "";
  let branchId = "";
  let token = "";
  let blade = "";
  let insurerId = "";
  let actor: ServiceActor;
  let seq = 0;

  function signedHeaders() {
    const h = new Headers({ "user-agent": "CarVolf/1.0 (Android)", "x-forwarded-for": "203.0.113.9", "x-carvolf-surface": "garage" });
    if (token) h.set("authorization", `Bearer ${token}`);
    current.headers = h;
    return h;
  }
  async function call(method: "GET" | "POST" | "PATCH", path: string, opts: { id?: string; taskId?: string; body?: unknown } = {}) {
    const h = signedHeaders();
    if (method !== "GET") h.set("content-type", "application/json");
    const handler = (await FILES[`../../src/app/api/v1/${path}/route.ts`]!())[method] as Handler;
    const request = new Request(`http://localhost:6003/api/v1/${path}`, { method, headers: h, body: method !== "GET" ? JSON.stringify(opts.body ?? {}) : undefined });
    const res = await handler(request, { params: Promise.resolve({ id: opts.id ?? "", taskId: opts.taskId ?? "" }) });
    return { status: res.status, json: await res.json() };
  }
  const done = async (r: ReturnType<typeof call>, status = 200) => {
    const { status: got, json } = await r;
    expect(got, JSON.stringify(json)).toBe(status);
    return json.data;
  };
  /** One of the web's estimate actions, by the same person. */
  async function web<T>(run: (a: typeof import("@bms-carvolf/core/features/estimates/actions")) => Promise<{ ok: true; data: T } | { ok: false; message: string }>) {
    const { runAsSurface } = await import("@bms-carvolf/core/server/surface");
    const actions = await import("@bms-carvolf/core/features/estimates/actions");
    signedHeaders();
    const r = await runAsSurface("garage", () => run(actions));
    if (!r.ok) throw new Error(r.message);
    return r.data;
  }

  type Panel = NonNullable<EstimateInput["charges"][number]["panel"]>;
  const paint = (unitPrice: string, panel?: Panel) => ({ kind: "labour" as const, description: "Paint", unitPrice, taxRate: "1800", ...(panel ? { panel, bodyAction: "paint" as const } : {}) });
  const wiper = (quantity: string, unitPrice: string) => ({ partId: blade, description: "Wiper blade", quantity, unitPrice, taxRate: "1800" });
  type Lines = Partial<Pick<EstimateInput, "parts" | "charges">>;
  const form = (lines: Lines): EstimateInput => ({ services: [], parts: [], charges: [], discountMode: "amount", discountValue: "", withGst: true, notes: "", intent: "send", ...lines });

  /** A car checked in for this line of work, with no job card yet. */
  async function visit(productKey: "garage" | "body_shop") {
    const { checkInVehicle } = await import("@bms-carvolf/core/features/jobs/service");
    const n = ++seq;
    const [c] = await db.insert(schema.customer).values({ garageId, code: `CU-${n}`, name: `Ravi Sharma ${n}`, phone: `+9198290${10000 + n}` }).returning();
    const [v] = await db.insert(schema.vehicle).values({ garageId, customerId: c!.id, make: "Maruti", model: "Swift VXi", registrationNo: `MH12RE${n}`, registrationKey: `MH12RE${stamp}${n}`, qrToken: `qr-re-${stamp}-${n}` }).returning();
    return (await db.transaction((tx) => checkInVehicle(tx, actor, { branchId, customerId: c!.id, vehicleId: v!.id, source: "walk_in", complaint: "", odometerIn: 42100, productKey }))).id;
  }
  /** A cashless claim whose estimate is with the insurer. */
  const claim = async (jobId: string) => (await db.insert(schema.insuranceClaim).values({ garageId, jobId, number: `CLM-${++seq}`, insurerId, kind: "cashless", status: "estimate_sent", policyNo: "POL-1", accidentOn: "2026-12-01" }).returning())[0]!;
  const change = (claimId: string, set: Partial<typeof schema.insuranceClaim.$inferInsert>) => db.update(schema.insuranceClaim).set(set).where(eq(schema.insuranceClaim.id, claimId));
  const estimated = (estimateId: string) => db.select().from(schema.estimateLine).where(eq(schema.estimateLine.estimateId, estimateId)).orderBy(asc(schema.estimateLine.sortOrder));
  const quote = async (jobId: string, lines: Lines): Promise<string> => (await done(call("POST", "estimates", { body: { jobId, intent: "send", ...lines } }), 201)).id;
  const approve = async (estimateId: string) => (await web((a) => a.approveCustomerEstimate(estimateId))).workOrderId;
  /** The changed estimate, agreed by the customer. */
  async function revise(estimateId: string, lines: Lines) {
    const { id } = await web((a) => a.saveEstimate({ estimateId }, form(lines)));
    await approve(id);
    return id;
  }
  const addByHand = (woId: string, body: object) => done(call("POST", "job-cards/[id]/lines", { id: woId, body }));
  const card = (woId: string) => db.select().from(schema.workOrderLine).where(eq(schema.workOrderLine.workOrderId, woId)).orderBy(asc(schema.workOrderLine.sortOrder));
  const reserved = async () => Number((await db.select().from(schema.stockLevel).where(eq(schema.stockLevel.partId, blade)))[0]!.reserved);
  /** Finish the work on the phone; the lines of the bill that makes. */
  async function finish(woId: string, jobId: string) {
    await done(call("POST", "job-cards/[id]/start", { id: woId }));
    const tasks = (await done(call("GET", "job-cards/[id]", { id: woId }))).tasks as { id: string }[];
    for (const t of tasks) await done(call("PATCH", "job-cards/[id]/tasks/[taskId]", { id: woId, taskId: t.id, body: { status: "done" } }));
    await done(call("POST", "job-cards/[id]/complete", { id: woId }));
    return db
      .select({ description: schema.invoiceLine.description, quantity: schema.invoiceLine.quantity, unitPrice: schema.invoiceLine.unitPrice })
      .from(schema.invoiceLine)
      .innerJoin(schema.invoice, eq(schema.invoice.id, schema.invoiceLine.invoiceId))
      .where(and(eq(schema.invoice.jobId, jobId), eq(schema.invoice.garageId, garageId)))
      .orderBy(asc(schema.invoiceLine.sortOrder));
  }

  beforeAll(async () => {
    Object.assign(process.env, VARS);
    bodyShop.released = true;
    const { authFor } = await import("@bms-carvolf/core/server/auth/auth");
    const { adjustStock } = await import("@bms-carvolf/core/server/inventory/stock");
    userId = (await authFor("garage").api.signUpEmail({ body: { email, password, name: "Meera Iyer" }, headers: new Headers() })).user.id;
    const [g] = await db.insert(schema.garage).values({ code: `RE${stamp}`, name: "Body Works", status: "active" }).returning();
    garageId = g!.id;
    const [b] = await db.insert(schema.branch).values({ garageId, code: "MAIN", name: "Baner", isPrimary: true }).returning();
    branchId = b!.id;
    await db.insert(schema.garageProduct).values((["garage", "inventory", "body_shop"] as const).map((productKey) => ({ garageId, productKey })));
    insurerId = (await db.insert(schema.insurer).values({ name: `Safe Insurance RE ${stamp}` }).returning())[0]!.id;
    await db.insert(schema.garageModuleOverride).values(MODULE_KEYS.map((moduleKey) => ({ garageId, moduleKey, enabled: true })));
    await db.insert(schema.garageSetting).values([
      { garageId, key: "workflow", value: { check_in: false, inspections: false, qc: false } },
      { garageId, key: "inventory", value: { trackQuantity: true } },
    ]);
    const rights = Object.fromEntries(MODULE_KEYS.map((m) => [m, ["view", "create", "edit", "delete"]]));
    const [r] = await db.insert(schema.role).values({ garageId, key: "garage_admin", name: "Garage Admin", permissions: rights }).returning();
    const [s] = await db.insert(schema.staff).values({ garageId, userId, roleId: r!.id, name: "Meera Iyer", phone: "+919800000006", employeeCode: "EMP-1", status: "active" }).returning();
    const [p] = await db.insert(schema.part).values({ garageId, partNumber: "WB-22", name: "Wiper blade", unit: "pc", sellingPrice: 300_00, taxRate: 1800 }).returning();
    blade = p!.id;
    actor = {
      user: { id: userId, name: "Meera Iyer", email },
      garage: { id: garageId, name: "Body Works", code: `RE${stamp}`, status: "active" },
      staff: { id: s!.id, name: "Meera Iyer", roleKey: "garage_admin", roleName: "Garage Admin" },
    } as unknown as ServiceActor;
    await db.transaction((tx) => adjustStock(tx, { garageId, branchId, partId: blade, userId }, { quantity: "50", reason: "opening" }));
    token = (await done(call("POST", "auth/sign-in", { body: { email, password } }))).token;
  });

  afterAll(async () => {
    bodyShop.released = wasReleased;
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    if (garageId) {
      for (const t of [schema.invoice, schema.stockMovement, schema.purchaseOrder, schema.job, schema.vehicle, schema.customer, schema.staff] as const) await db.delete(t).where(eq(t.garageId, garageId));
      await db.delete(schema.garage).where(eq(schema.garage.id, garageId));
    }
    if (insurerId) await db.delete(schema.insurer).where(eq(schema.insurer.id, insurerId));
    if (userId) {
      await db.delete(schema.securityEvent).where(eq(schema.securityEvent.userId, userId));
      await db.delete(schema.user).where(eq(schema.user.id, userId));
    }
    await pool.end();
  });

  it("Garage: prices the estimate's own line, keeps the one added by hand, and bills both right", async () => {
    const jobId = await visit("garage");
    const v1 = await quote(jobId, { parts: [wiper("1", "300")], charges: [paint("1000")] });
    const woId = await approve(v1);
    await addByHand(woId, paint("3000"));
    await addByHand(woId, { kind: "part", ...wiper("2", "250") });
    await addByHand(woId, { kind: "part", ...wiper("1", "300"), underWarranty: true });
    const v2 = await revise(v1, { parts: [wiper("3", "320")], charges: [paint("1500")] });

    const after = [["Wiper blade", 3, 320_00], ["Paint", 1, 1500_00], ["Paint", 1, 3000_00], ["Wiper blade", 2, 250_00], ["Wiper blade", 1, 0]];
    const now = async () => (await card(woId)).map((l) => [l.description, Number(l.quantity), l.unitPrice]);
    expect(await now()).toEqual(after);
    expect(await reserved()).toBe(6);
    // Approving the same prices again changes nothing.
    await revise(v2, { parts: [wiper("3", "320")], charges: [paint("1500")] });
    expect(await now()).toEqual(after);
    // What the phone shows for it.
    const shown = (await done(call("GET", "job-cards/[id]", { id: woId }))).lines as { description: string; quantity: string }[];
    expect(shown.map((l) => [l.description, Number(l.quantity)])).toEqual(after.map((l) => l.slice(0, 2)));
    const billed = after.map(([name, ...l], i) => [i === 4 ? `${name} (Warranty)` : name, ...l]);
    expect((await finish(woId, jobId)).map((l) => [l.description, Number(l.quantity), l.unitPrice])).toEqual(billed);
  });

  it("Garage: work the revised estimate drops leaves the card, however it got there", async () => {
    const jobId = await visit("garage");
    const v1 = await quote(jobId, { parts: [wiper("1", "300")], charges: [paint("1000")] });
    const woId = await approve(v1);
    await addByHand(woId, paint("3000"));
    await addByHand(woId, { kind: "part", ...wiper("2", "250") });
    await revise(v1, { parts: [wiper("1", "320")] });
    expect((await card(woId)).map((l) => [l.description, Number(l.quantity), l.unitPrice])).toEqual([["Wiper blade", 1, 320_00], ["Wiper blade", 2, 250_00]]);
  });

  it("Body Shop: a revision does the same, for an estimate from an app that doesn't know panels", async () => {
    const jobId = await visit("body_shop");
    const v1 = await quote(jobId, { parts: [wiper("1", "300")], charges: [paint("1000")] });
    const woId = await approve(v1);
    await addByHand(woId, paint("3000"));
    await addByHand(woId, { kind: "part", ...wiper("2", "250") });
    await revise(v1, { parts: [wiper("3", "320")], charges: [paint("1500")] });
    const after = [["Wiper blade", 3, 320_00], ["Paint", 1, 1500_00], ["Paint", 1, 3000_00], ["Wiper blade", 2, 250_00]];
    expect((await card(woId)).map((l) => [l.description, Number(l.quantity), l.unitPrice])).toEqual(after);
    expect((await finish(woId, jobId)).map((l) => [l.description, Number(l.quantity), l.unitPrice])).toEqual(after);
  });

  it("Body Shop: an estimate saved here keeps each line's reference through a revision and onto the job card", async () => {
    const jobId = await visit("body_shop");
    const v1 = await quote(jobId, { parts: [wiper("1", "300")], charges: [paint("1000", "bonnet"), paint("2000", "roof")] });
    const before = await estimated(v1);
    expect(before.map((l) => [l.description, l.panel, l.bodyAction])).toEqual([["Wiper blade", null, null], ["Paint", "bonnet", "paint"], ["Paint", "roof", "paint"]]);
    const [, bonnet, roof] = before.map((l) => l.lineRef);
    expect(new Set(before.map((l) => l.lineRef)).size).toBe(3);
    expect(before.every((l) => l.lineRef)).toBe(true);
    const woId = await approve(v1);
    expect((await card(woId)).map((l) => l.lineRef)).toEqual(before.map((l) => l.lineRef));

    const v2 = await revise(v1, { charges: [paint("2000", "roof"), paint("1500", "bonnet"), paint("700", "boot")] });
    const lines = await estimated(v2);
    expect(lines.map((l) => [l.panel, l.lineRef])).toEqual([["roof", roof], ["bonnet", bonnet], ["boot", expect.any(String)]]);
    expect((await card(woId)).map((l) => [l.panel, l.unitPrice, l.lineRef])).toEqual([["bonnet", 1500_00, bonnet], ["roof", 2000_00, roof], ["boot", 700_00, lines[2]!.lineRef]]);
    expect((await finish(woId, jobId)).map((l) => l.description)).toEqual(["Paint (Bonnet)", "Paint (Roof)", "Paint (Boot / Tailgate)"]);
  });

  it("Garage: a panel sent for a Garage job is dropped, and its lines have no reference", async () => {
    const id = await quote(await visit("garage"), { charges: [paint("1000", "bonnet")] });
    expect(await estimated(id)).toMatchObject([{ description: "Paint", panel: null, bodyAction: null, lineRef: null }]);
    expect(await card(await approve(id))).toMatchObject([{ description: "Paint", panel: null, bodyAction: null, lineRef: null }]);
  });

  it("a cashless claim keeps the job card from opening until the insurer decides", async () => {
    const jobId = await visit("body_shop");
    const c = await claim(jobId);
    const id = await quote(jobId, { charges: [paint("1000")] }); // the estimate itself never waits
    await expect(approve(id)).rejects.toThrow(`The insurer hasn't decided cashless claim ${c.number}.`);
    expect(await db.$count(schema.workOrder, eq(schema.workOrder.jobId, jobId))).toBe(0);
    expect((await db.select().from(schema.estimate).where(eq(schema.estimate.id, id)))[0]!.status).toBe("sent");
    await change(c.id, { status: "partly_approved" });
    expect(await card(await approve(id))).toMatchObject([{ description: "Paint", unitPrice: 1000_00 }]);
  });

  it("a cashless claim keeps an open job card from being finished on the phone", async () => {
    const jobId = await visit("body_shop");
    const woId = await approve(await quote(jobId, { charges: [paint("1000")] }));
    await done(call("POST", "job-cards/[id]/start", { id: woId }));
    const c = await claim(jobId);
    const refused = await call("POST", "job-cards/[id]/complete", { id: woId });
    expect([refused.status, refused.json.error?.code]).toEqual([409, "rejected"]);
    expect(refused.json.error.message).toContain(`hasn't decided cashless claim ${c.number}`);
    expect(await db.$count(schema.invoice, eq(schema.invoice.jobId, jobId))).toBe(0);
    expect((await done(call("GET", "job-cards/[id]", { id: woId }))).status).toBe("in_progress");
    // The customer pays instead: nothing waits.
    await change(c.id, { kind: "reimbursement" });
    await done(call("POST", "job-cards/[id]/complete", { id: woId }));
    expect(await db.$count(schema.invoice, eq(schema.invoice.jobId, jobId))).toBe(1);
  });
});
