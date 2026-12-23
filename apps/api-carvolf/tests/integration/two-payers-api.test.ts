import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { and, eq, sql } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "@bms-carvolf/database/schema";
import { MODULE_KEYS } from "@bms-carvolf/config/modules";
import type { ServiceActor } from "@bms-carvolf/core/features/jobs/service";

/*
 * A job billed to an insurer and to the customer, as a phone sees it: the real sign-in and routes
 * against the test database. The rules themselves are in two-payers.test.ts. "One invoice" states
 * whole answers, so it also passes on the code from before there were two payers.
 *
 * No /api/v1 route records a payment, allows Pay Later, ticks the handover checklist or issues a gate
 * pass. Those run here through core, as the web runs them, and the phone's routes read the result.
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
const FILES = import.meta.glob<Record<string, unknown>>(["../../src/app/api/v1/**/route.ts", "../../src/app/api/notifications/feed/route.ts"]);
type Invoice = typeof schema.invoice.$inferSelect;
type Row = Partial<typeof schema.invoice.$inferInsert>;
type Listed = { id: string; jobId: string };

describe.skipIf(!url)("two payers through the mobile API (integration)", () => {
  const pool = new Pool({ connectionString: url, max: 1 });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  const stamp = Date.now().toString().slice(-8);
  const password = `Two-payers-${stamp}`;
  /** Meera runs the garage, Arun works only at its second branch, and Zoya runs another garage. */
  const people = { meera: { id: "", token: "" }, arun: { id: "", token: "" }, zoya: { id: "", token: "" } };
  type Who = keyof typeof people;
  let garageId = "";
  let otherGarageId = "";
  let mainId = "";
  let farId = "";
  let insurerId = "";
  let actor: ServiceActor;
  let seq = 0;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
  const LATE = "2026-01-01";

  function headersFor(who: Who, branch?: string) {
    const h = new Headers({ "user-agent": "CarVolf/1.0 (Android)", "x-forwarded-for": "203.0.113.9", "x-carvolf-surface": "garage" });
    if (people[who].token) h.set("authorization", `Bearer ${people[who].token}`);
    if (branch) h.set("x-carvolf-branch", branch);
    current.headers = h;
    return h;
  }
  async function call(method: "GET" | "POST" | "DELETE", path: string, opts: { who?: Who; branch?: string; id?: string; query?: string; body?: unknown } = {}) {
    const h = headersFor(opts.who ?? "meera", opts.branch);
    const body = method === "POST" ? JSON.stringify(opts.body ?? {}) : undefined;
    if (body) h.set("content-type", "application/json");
    const file = path === "notifications/feed" ? path : `v1/${path}`;
    const handler = (await FILES[`../../src/app/api/${file}/route.ts`]!())[method] as Handler;
    const res = await handler(new Request(`http://localhost:6003/api/${file}${opts.query ?? ""}`, { method, headers: h, body }), { params: Promise.resolve({ id: opts.id ?? "" }) });
    return { status: res.status, json: await res.json() };
  }
  const get = async (path: string, query = "", who: Who = "meera", branch?: string) => {
    const r = await call("GET", path, { query, who, branch });
    expect(r.status, JSON.stringify(r.json)).toBe(200);
    return r.json.data;
  };
  const delivery = async (jobId: string) => (await get("deliveries", "?tab=all&size=100")).rows.find((r: Listed) => r.jobId === jobId);
  const owed = async (who: Who = "meera", branch?: string): Promise<Listed[]> => (await get("payments/outstanding", "?size=100", who, branch)).rows;
  const scan = (token: string, who: Who = "meera") => call("POST", "gate-passes/verify-scan", { who, body: { token } });
  const otp = (id: string, code: string, who: Who = "meera") => call("POST", "gate-passes/[id]/verify-otp", { who, id, body: { otp: code } });

  /** A finished job at the main branch, waiting to leave. */
  async function finishedJob() {
    const n = ++seq;
    const [c] = await db.insert(schema.customer).values({ garageId, code: `CU-${n}`, name: `Ravi Sharma ${n}`, phone: `+9198290${10000 + n}` }).returning();
    const [v] = await db.insert(schema.vehicle).values({ garageId, customerId: c!.id, make: "Maruti", model: "Swift VXi", registrationNo: `MH12TP${n}`, registrationKey: `MH12TP${stamp}${n}`, qrToken: `qr-tp-${stamp}-${n}` }).returning();
    const [j] = await db.insert(schema.job).values({ garageId, branchId: mainId, jobNumber: `TA${stamp}_${n}`, customerId: c!.id, vehicleId: v!.id, stage: "ready_for_delivery", odometerIn: 100 }).returning();
    await db.insert(schema.workOrder).values({ garageId, jobId: j!.id, number: `JC-${n}`, status: "completed", isLocked: true });
    return { n, jobId: j!.id, jobNumber: j!.jobNumber, customerId: c!.id, vehicleId: v!.id, customerName: c!.name, registrationNo: v!.registrationNo };
  }
  type Job = Awaited<ReturnType<typeof finishedJob>>;
  const ISSUED: Row = { status: "issued", dueDate: LATE, issuedAt: new Date() };
  const PAID = (total: number): Row => ({ ...ISSUED, total, amountPaid: total, paymentStatus: "paid" });
  /** The insurer's is always the newer of the two, which is the one the old code looked at. */
  async function bill(j: Job, payer: "customer" | "insurer", over: Row): Promise<Invoice> {
    const total = over.total ?? 300_00;
    const [inv] = await db
      .insert(schema.invoice)
      .values({ garageId, branchId: mainId, jobId: j.jobId, customerId: j.customerId, vehicleId: j.vehicleId, customerName: payer === "insurer" ? "Safe Insurance Co" : j.customerName, ...(payer === "insurer" ? { payer, insurerId } : {}), number: over.status === "issued" ? `INV-${stamp}-${++seq}` : null, taxableAmount: total, subtotal: total, total, ...over })
      .returning();
    await db.insert(schema.invoiceLine).values({ invoiceId: inv!.id, kind: "labour", description: "Bumper repair", unitPrice: total, taxableAmount: total, total });
    return inv!;
  }
  const change = (inv: Invoice, set: Row) => db.update(schema.invoice).set(set).where(eq(schema.invoice.id, inv.id));
  const read = async (inv: Invoice) => (await db.select().from(schema.invoice).where(eq(schema.invoice.id, inv.id)))[0]!;
  /** The web's Issue Gate Pass, then what the phone needs to release it. */
  async function gatePass(j: Job) {
    const { issueGatePass, setChecklistItem } = await import("@bms-carvolf/core/features/delivery/service");
    const { MANUAL_CHECK_KEYS } = await import("@bms-carvolf/core/features/delivery/schemas");
    for (const k of MANUAL_CHECK_KEYS) await db.transaction((tx) => setChecklistItem(tx, actor, j.jobId, k, true));
    const pass = await db.transaction((tx) => issueGatePass(tx, actor, j.jobId, { receiverName: "Ravi", receiverPhone: "+919829012345", relation: "owner", odometerOut: 120 }));
    const [row] = await db.select().from(schema.gatePass).where(eq(schema.gatePass.id, pass.id));
    return { id: pass.id, number: pass.number, otp: pass.otp, token: row!.scanToken };
  }
  /** Record Payment on the web, by this person, through the action both apps share. */
  async function pay(who: Who, j: Job, inv: Invoice, mode: "full" | "partial" | "pay_later", amount = "300", branch?: string) {
    const { runAsSurface } = await import("@bms-carvolf/core/server/surface");
    const { recordPaymentAction } = await import("@bms-carvolf/core/features/payments/actions");
    headersFor(who, branch);
    return runAsSurface("garage", () => recordPaymentAction({ customerId: j.customerId, mode, method: "cash", amount, receivedOn: today, invoiceIds: [inv.id], dueDate: today }));
  }

  beforeAll(async () => {
    Object.assign(process.env, VARS);
    const { authFor } = await import("@bms-carvolf/core/server/auth/auth");
    const [g, og] = await db.insert(schema.garage).values([{ code: `TA${stamp}`, name: "Body Works", status: "active" }, { code: `TB${stamp}`, name: "Other Garage", status: "active" }]).returning();
    [garageId, otherGarageId] = [g!.id, og!.id];
    const branches = await db
      .insert(schema.branch)
      .values([
        { garageId, code: "MAIN", name: "Baner", isPrimary: true },
        { garageId, code: "FAR", name: "Wakad" },
        { garageId: otherGarageId, code: "MAIN", name: "Other Main", isPrimary: true },
      ])
      .returning();
    [mainId, farId] = branches.map((b) => b.id) as [string, string];
    const rights = Object.fromEntries(MODULE_KEYS.map((m) => [m, ["view", "create", "edit", "delete"]]));
    for (const id of [garageId, otherGarageId]) await db.insert(schema.garageModuleOverride).values(MODULE_KEYS.map((moduleKey) => ({ garageId: id, moduleKey, enabled: true })));
    await db.insert(schema.garageSetting).values({ garageId, key: "workflow", value: { check_in: false, inspections: false, qc: false } });
    for (const [who, at, roleKey, name] of [["meera", garageId, "garage_admin", "Meera Iyer"], ["arun", garageId, "service_advisor", "Arun Nair"], ["zoya", otherGarageId, "garage_admin", "Zoya Khan"]] as const) {
      const email = `tp-${who}-${stamp}@example.test`;
      people[who].id = (await authFor("garage").api.signUpEmail({ body: { email, password, name }, headers: new Headers() })).user.id;
      const [r] = await db.insert(schema.role).values({ garageId: at, key: roleKey, name: roleKey, permissions: rights }).returning();
      const [s] = await db.insert(schema.staff).values({ garageId: at, userId: people[who].id, roleId: r!.id, name, phone: "+919800000005", employeeCode: `EMP-${who}`, status: "active" }).returning();
      if (who === "arun") await db.insert(schema.staffBranch).values({ staffId: s!.id, branchId: farId });
      const signedIn = await call("POST", "auth/sign-in", { who, body: { email, password } });
      expect(signedIn.status, JSON.stringify(signedIn.json)).toBe(200);
      people[who].token = signedIn.json.data.token;
    }
    insurerId = (await db.insert(schema.insurer).values({ name: `Safe Insurance ${stamp}` }).returning())[0]!.id;
    actor = {
      user: { id: people.meera.id, name: "Meera Iyer", email: `tp-meera-${stamp}@example.test` },
      garage: { id: garageId, name: "Body Works", code: `TA${stamp}`, status: "active" },
      staff: { id: "00000000-0000-7000-8000-000000000000", name: "Meera Iyer", roleKey: "garage_admin", roleName: "Garage Admin" },
    } as unknown as ServiceActor;
  });
  const clear = async () => {
    for (const t of [schema.payment, schema.invoice, schema.job] as const) await db.delete(t).where(eq(t.garageId, garageId));
  };
  beforeEach(clear);
  afterAll(async () => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    for (const id of [garageId, otherGarageId].filter(Boolean)) {
      for (const t of [schema.payment, schema.invoice, schema.stockMovement, schema.supplierBill, schema.job, schema.vehicle, schema.customer, schema.staff] as const) await db.delete(t).where(eq(t.garageId, id));
      await db.delete(schema.garage).where(eq(schema.garage.id, id));
    }
    if (insurerId) await db.delete(schema.insurer).where(eq(schema.insurer.id, insurerId));
    for (const { id } of Object.values(people)) {
      if (!id) continue;
      await db.delete(schema.securityEvent).where(eq(schema.securityEvent.userId, id));
      await db.delete(schema.user).where(eq(schema.user.id, id));
    }
    await pool.end();
  });

  describe("one invoice, as before", () => {
    it("lists, adds up and releases a paid job with the same answers", async () => {
      const j = await finishedJob();
      const inv = await bill(j, "customer", { ...ISSUED, total: 300_00 });
      // Owed: held out of deliveries, and in every figure of what is due.
      expect(await delivery(j.jobId)).toBeUndefined();
      expect(await owed()).toEqual([
        { id: inv.id, number: inv.number, customerName: j.customerName, vehicle: "Maruti Swift VXi", registrationNo: j.registrationNo, dueDate: LATE, daysOverdue: expect.any(Number), bucket: "90+", total: 300_00, amountPaid: 0, due: 300_00, payLater: false },
      ]);
      expect((await get("payments")).pending).toEqual({ value: 300_00, n: 1 });
      const o = await get("overview", "?period=month");
      expect([o.headline.pending, o.headline.revenue]).toEqual([{ value: 300_00, invoices: 1, overdue: 1 }, { value: 300_00, invoices: 1 }]);
      expect(o.pending).toEqual([{ id: inv.id, number: inv.number, customerName: j.customerName, dueDate: LATE, daysOverdue: expect.any(Number), due: 300_00 }]);

      expect(await pay("meera", j, inv, "partial", "100")).toMatchObject({ ok: true });
      expect(await delivery(j.jobId)).toBeUndefined();
      expect((await owed())[0]).toMatchObject({ amountPaid: 100_00, due: 200_00 });
      expect(await pay("meera", j, inv, "full", "200")).toMatchObject({ ok: true });
      expect(await owed()).toEqual([]);
      const row = { jobId: j.jobId, jobNumber: j.jobNumber, customerName: j.customerName, vehicle: "Maruti Swift VXi", registrationNo: j.registrationNo, woNumber: `JC-${j.n}`, bill: "paid", balance: 0, status: "ready", gatePassNumber: null, readyAt: null, deliveredAt: null };
      expect(await delivery(j.jobId)).toEqual(row);
      const p = await get("payments");
      expect([p.pending, p.rate, p.issuedValue, p.collected]).toEqual([{ value: 0, n: 0 }, 100, 300_00, { value: 300_00, n: 2 }]);
      expect(p.recent.map((r: { invoices: string[] }) => r.invoices)).toEqual([[inv.number], [inv.number]]);

      const pass = await gatePass(j);
      expect(await delivery(j.jobId)).toEqual({ ...row, status: "gate_pass_issued", gatePassNumber: pass.number });
      expect((await call("POST", "gate-passes/lookup", { body: { number: pass.number } })).json.data).toMatchObject({ id: pass.id, state: "active", jobId: j.jobId });
      expect((await scan(pass.token)).json.data).toEqual({ released: true, number: pass.number, jobId: j.jobId, jobNumber: j.jobNumber, method: "scan" });
      expect((await scan(pass.token)).json.data).toMatchObject({ released: false, reason: "used" });
    });

    it("releases on Pay Later, and still shows what is due", async () => {
      const j = await finishedJob();
      const inv = await bill(j, "customer", { ...ISSUED, total: 300_00 });
      expect(await pay("meera", j, inv, "pay_later")).toMatchObject({ ok: true });
      expect(await delivery(j.jobId)).toMatchObject({ bill: "pay_later", balance: 300_00 });
      expect(await owed()).toMatchObject([{ id: inv.id, due: 300_00, payLater: true }]);
      const pass = await gatePass(j);
      expect((await otp(pass.id, pass.otp)).json.data).toMatchObject({ released: true, method: "otp" });
    });

    it("holds a job with no invoice or only a draft, and stops at the gate when the bill opens again", async () => {
      const none = await finishedJob();
      const draft = await finishedJob();
      await bill(draft, "customer", {});
      const j = await finishedJob();
      const inv = await bill(j, "customer", PAID(300_00));
      expect((await get("deliveries", "?tab=all")).rows.map((r: Listed) => r.jobId)).toEqual([j.jobId]);
      expect(await delivery(none.jobId)).toBeUndefined();
      const pass = await gatePass(j);
      await change(inv, { amountPaid: 100_00, paymentStatus: "partial" });
      const refused = { released: false, reason: "unpaid", message: `The bill for ${j.jobNumber} isn't settled. Send the customer back to the service desk.` };
      expect((await scan(pass.token)).json.data).toEqual(refused);
      expect((await otp(pass.id, pass.otp)).json.data).toEqual(refused);
    });
  });

  describe("an insurer's invoice and the customer's", () => {
    it("holds the car while the customer owes, though the insurer has paid", async () => {
      const j = await finishedJob();
      const own = await bill(j, "customer", { ...ISSUED, total: 300_00 });
      await bill(j, "insurer", PAID(700_00));
      expect(await delivery(j.jobId)).toBeUndefined();
      expect((await get("deliveries", "?tab=all")).counts).toEqual({ ready: 0, gate_pass_issued: 0 });
      await expect(gatePass(j)).rejects.toThrow(`waiting for payment on ${own.number}`);
      expect(await pay("meera", j, own, "full")).toMatchObject({ ok: true });
      expect(await delivery(j.jobId)).toMatchObject({ bill: "paid", balance: 0 });
    });

    it("stops at the gate when the customer owes again, though the insurer has paid", async () => {
      const j = await finishedJob();
      const own = await bill(j, "customer", PAID(300_00));
      await bill(j, "insurer", PAID(700_00));
      const pass = await gatePass(j);
      await change(own, { amountPaid: 100_00, paymentStatus: "partial" });
      expect((await otp(pass.id, pass.otp)).json.data).toMatchObject({ released: false, reason: "unpaid" });
      expect((await scan(pass.token)).json.data).toMatchObject({ released: false, reason: "unpaid" });
      await change(own, { amountPaid: 300_00, paymentStatus: "paid" });
      expect((await scan(pass.token)).json.data).toMatchObject({ released: true });
    });

    it("holds the car until the insurer's invoice is issued, then lets it go unpaid", async () => {
      const j = await finishedJob();
      await bill(j, "customer", PAID(300_00));
      const theirs = await bill(j, "insurer", { total: 700_00 });
      expect(await delivery(j.jobId)).toBeUndefined();
      await expect(gatePass(j)).rejects.toThrow("Issue the insurer's invoice first");
      await change(theirs, { ...ISSUED, number: `INV-${stamp}-I${j.n}` });
      // The row is the customer's bill, never the ₹700 the insurer owes.
      expect(await delivery(j.jobId)).toMatchObject({ bill: "paid", balance: 0 });
      const pass = await gatePass(j);
      // Back to a draft after the pass: the gate asks again.
      await change(theirs, { status: "draft" });
      expect((await scan(pass.token)).json.data).toMatchObject({ released: false, reason: "unpaid" });
      await change(theirs, { status: "issued" });
      expect((await scan(pass.token)).json.data).toMatchObject({ released: true });
    });

    it("shows the customer owing nothing when only the insurer is billed", async () => {
      const j = await finishedJob();
      await bill(j, "insurer", { ...ISSUED, total: 700_00 });
      expect(await delivery(j.jobId)).toMatchObject({ bill: "paid", balance: 0 });
      expect(await owed()).toEqual([]);
    });

    it("keeps the insurer's debt out of everything a customer owes", async () => {
      const j = await finishedJob();
      const own = await bill(j, "customer", { ...ISSUED, total: 300_00 });
      const theirs = await bill(j, "insurer", { ...ISSUED, total: 700_00 });
      const out = await get("payments/outstanding");
      expect(out.rows.map((r: Listed) => r.id)).toEqual([own.id]);
      expect([out.total, out.ageing.reduce((s: number, a: { value: number }) => s + a.value, 0)]).toEqual([1, 300_00]);
      const p = await get("payments");
      expect([p.pending, p.issuedValue, p.rate]).toEqual([{ value: 300_00, n: 1 }, 300_00, 0]);
      const o = await get("overview", "?period=month");
      expect(o.headline.pending).toEqual({ value: 300_00, invoices: 1, overdue: 1 });
      expect(o.headline.revenue).toEqual({ value: 1000_00, invoices: 2 }); // both are the garage's income
      expect(o.pending.map((r: Listed) => r.id)).toEqual([own.id]);
      const feed = await call("GET", "notifications/feed");
      expect(feed.status, JSON.stringify(feed.json)).toBe(200);
      const alert = feed.json.alerts.find((a: { key: string }) => a.key === "overdue_invoices");
      expect(alert.items.map((i: Listed) => i.id)).toEqual([own.id]);
      expect(JSON.stringify([out, p, o.pending, alert])).not.toContain(theirs.number);
    });

    it("never settles the insurer's invoice with the customer's money or Pay Later", async () => {
      const j = await finishedJob();
      await bill(j, "customer", { ...ISSUED, total: 300_00 });
      const theirs = await bill(j, "insurer", { ...ISSUED, total: 700_00 });
      expect(await pay("meera", j, theirs, "partial", "100")).toEqual({ ok: false, message: `${theirs.number} is owed by the insurer, not ${j.customerName}.` });
      expect(await pay("meera", j, theirs, "full", "700")).toMatchObject({ ok: false });
      expect(await pay("meera", j, theirs, "pay_later")).toMatchObject({ ok: false, message: expect.stringContaining("Pay Later doesn't apply") });
      expect(await read(theirs)).toMatchObject({ amountPaid: 0, paymentStatus: "unpaid", payLater: false });
      expect(await db.select().from(schema.payment).where(eq(schema.payment.garageId, garageId))).toEqual([]);
    });

    it("drafts the customer's invoice on Work Complete and leaves the insurer's draft alone", async () => {
      const { createWorkOrder } = await import("@bms-carvolf/core/features/job-sheets/service");
      const { checkInVehicle } = await import("@bms-carvolf/core/features/jobs/service");
      const f = await finishedJob();
      await db.delete(schema.job).where(eq(schema.job.id, f.jobId));
      const opened = await db.transaction((tx) => checkInVehicle(tx, actor, { branchId: mainId, customerId: f.customerId, vehicleId: f.vehicleId, source: "walk_in", complaint: "", odometerIn: 42100 }));
      const j: Job = { ...f, jobId: opened.id };
      const { id } = await db.transaction((tx) => createWorkOrder(tx, actor, { jobId: j.jobId, source: "manual", tasks: [], lines: [] }));
      expect((await call("POST", "job-cards/[id]/lines", { id, body: { kind: "labour", description: "Denting", unitPrice: "250", taxRate: "0" } })).status).toBe(200);
      expect((await call("POST", "job-cards/[id]/start", { id })).status).toBe(200);
      const theirs = await bill(j, "insurer", { total: 700_00 });
      const done = await call("POST", "job-cards/[id]/complete", { id });
      expect(done.status, JSON.stringify(done.json)).toBe(200);
      const own = await db.select().from(schema.invoice).where(and(eq(schema.invoice.jobId, j.jobId), eq(schema.invoice.payer, "customer")));
      expect(own).toMatchObject([{ status: "draft", total: 250_00 }]);
      expect(await read(theirs)).toMatchObject({ status: "draft", total: 700_00, customerName: "Safe Insurance Co" });
    });

    it("bills a counter sale to the customer whatever a phone sends", async () => {
      const j = await finishedJob();
      const [st] = await db.insert(schema.state).values({ name: `Two Payers State ${stamp}`, code: "ZY", gstCode: "96" }).returning();
      const line = { kind: "labour", garageServiceId: "", partId: "", description: "Polish", hsnSac: "", quantity: "1", unit: "", unitPrice: "100", discount: "", taxRate: "0" };
      const r = await call("POST", "invoices", { body: { customerId: j.customerId, placeOfSupplyStateId: st!.id, lines: [line], payer: "insurer", insurerId, jobId: j.jobId } });
      expect(r.status, JSON.stringify(r.json)).toBe(201);
      const [inv] = await db.select().from(schema.invoice).where(eq(schema.invoice.id, r.json.data.id));
      expect(inv).toMatchObject({ payer: "customer", insurerId: null, jobId: null });
      await db.delete(schema.invoice).where(eq(schema.invoice.id, inv!.id));
      await db.delete(schema.state).where(eq(schema.state.id, st!.id));
    });
  });

  describe("invoices of another garage or branch", () => {
    async function both() {
      const j = await finishedJob();
      const own = await bill(j, "customer", PAID(300_00));
      const theirs = await bill(j, "insurer", { ...ISSUED, total: 700_00 });
      const pass = await gatePass(j);
      await change(own, { amountPaid: 0, paymentStatus: "unpaid", payLater: true });
      return { j, own, theirs, pass };
    }

    it("refuses another garage", async () => {
      const { j, own, theirs, pass } = await both();
      expect(await owed("zoya")).toEqual([]);
      expect((await get("deliveries", "?tab=all", "zoya")).rows).toEqual([]);
      expect((await get("payments", "", "zoya")).pending).toEqual({ value: 0, n: 0 });
      expect((await call("GET", "invoices/customers/[id]", { who: "zoya", id: j.customerId })).status).toBe(404);
      for (const body of [{ token: pass.token }, { number: pass.number }]) expect((await call("POST", "gate-passes/lookup", { who: "zoya", body })).status).toBe(404);
      expect((await scan(pass.token, "zoya")).json.data).toMatchObject({ released: false, reason: "not_found" });
      expect((await otp(pass.id, pass.otp, "zoya")).json.data).toMatchObject({ released: false, reason: "not_found" });
      for (const inv of [own, theirs]) {
        expect(await pay("zoya", j, inv, "partial", "100")).toMatchObject({ ok: false });
        expect(await pay("zoya", j, inv, "pay_later")).toEqual({ ok: false, message: "This invoice no longer exists." });
      }
      expect(await read(own)).toMatchObject({ amountPaid: 0 });
      expect((await scan(pass.token)).json.data).toMatchObject({ released: true }); // its own garage still can
    });

    it("refuses someone who works only at another branch", async () => {
      const { j, own, theirs, pass } = await both();
      // Asking for the main branch doesn't open it: Arun stays at his own.
      for (const branch of [farId, mainId]) {
        expect(await owed("arun", branch)).toEqual([]);
        expect((await get("deliveries", "?tab=all", "arun", branch)).rows).toEqual([]);
        expect((await get("payments", "", "arun", branch)).pending).toEqual({ value: 0, n: 0 });
      }
      for (const r of [await scan(pass.token, "arun"), await otp(pass.id, pass.otp, "arun")]) expect(r.status, JSON.stringify(r.json)).toBe(409);
      for (const inv of [own, theirs]) expect(await pay("arun", j, inv, "pay_later")).toEqual({ ok: false, message: "This invoice no longer exists." });
      expect((await db.select().from(schema.job).where(eq(schema.job.id, j.jobId)))[0]).toMatchObject({ stage: "ready_for_delivery" });
    });
  });

  it("archives a part that is only on a supplier bill, instead of failing to delete it", async () => {
    const [sup] = await db.insert(schema.supplier).values({ garageId, name: "City Spares" }).returning();
    const [b] = await db.insert(schema.supplierBill).values({ garageId, branchId: mainId, supplierId: sup!.id, supplierBillNo: "77", billDate: "2026-11-01", financialYear: "2026-27", dueDate: "2026-11-01" }).returning();
    const parts = await db.insert(schema.part).values([1, 2].map((n) => ({ garageId, partNumber: `BP-${n}`, name: `Bumper clip ${n}`, sellingPrice: 100_00 }))).returning();
    await db.insert(schema.supplierBillLine).values(parts.map((p) => ({ garageId, billId: b!.id, partId: p.id, description: p.name, quantity: "1", unitCost: 50_00, taxRate: 0 })));
    const one = await call("DELETE", "parts/[id]", { id: parts[0]!.id });
    expect(one.status, JSON.stringify(one.json)).toBe(200);
    const many = await call("POST", "parts/bulk-delete", { body: { ids: [parts[1]!.id] } });
    expect(many.status, JSON.stringify(many.json)).toBe(200);
    const left = await db.select().from(schema.part).where(eq(schema.part.garageId, garageId));
    expect(left.map((p) => p.deletedAt !== null)).toEqual([true, true]);
  });

  it("answers 409, not a server error, when something the check doesn't know points at a part", async () => {
    // Stands in for a document line added between the check and the delete.
    const table = `part_race_${stamp}`;
    const [p] = await db.insert(schema.part).values({ garageId, partNumber: "RACE-1", name: "Fog lamp", sellingPrice: 100_00 }).returning();
    await db.execute(sql.raw(`create table "${table}" (part_id uuid references part(id) on delete restrict)`));
    try {
      await db.execute(sql.raw(`insert into "${table}" values ('${p!.id}')`));
      const r = await call("DELETE", "parts/[id]", { id: p!.id });
      expect(r.status, JSON.stringify(r.json)).toBe(409);
      expect(r.json.error.message).toBe("A part was just used on a document or stock movement. Nothing was deleted. Refresh and try again.");
    } finally {
      await db.execute(sql.raw(`drop table "${table}"`));
    }
  });
});
