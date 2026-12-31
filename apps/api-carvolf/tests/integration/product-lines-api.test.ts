import { mkdtemp, readdir, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import sharp from "sharp";
import { drizzle } from "drizzle-orm/node-postgres";
import { and, eq, inArray } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "@bms-carvolf/database/schema";

/*
 * Product lines through the mobile API, with the real sign-in and routes against the test database:
 * which line a new job gets, prices by car size, before/after photos, rights and tenant isolation.
 *
 * Neha works in three businesses: Pune Motors (Garage and Inventory, like every garage today), Gloss
 * (Detailing Studio only) and Both (all three lines, with branches narrowed to one). Vikram can only
 * view in Both. Omkar works in Pune Motors alone, so everything in Both is another business to them.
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
  LOCAL_UPLOAD_DIR: "",
};
const saved = Object.fromEntries([...Object.keys(VARS), "BLOB_READ_WRITE_TOKEN"].map((k) => [k, process.env[k]]));

type Handler = (request: Request, route: { params: Promise<Record<string, string>> }) => Promise<Response>;
type Who = "neha" | "vikram" | "omkar";
type Place = { garage: string; branch: string; vehicle: string };

describe.skipIf(!url)("product lines through the mobile API (integration)", () => {
  const pool = new Pool({ connectionString: url, max: 1 });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  const stamp = Date.now().toString().slice(-8);
  const password = `Product-lines-${stamp}`;
  const users: Record<Who, { id: string; token: string }> = { neha: { id: "", token: "" }, vikram: { id: "", token: "" }, omkar: { id: "", token: "" } };
  const routes = {} as Record<"me" | "list" | "create" | "card" | "options" | "lines" | "estimate" | "size" | "photo" | "addLine" | "saveEstimate" | "removePoint" | "services", Handler>;
  const make = { id: "", model: "" };
  const pune: Place = { garage: "", branch: "", vehicle: "" };
  const gloss: Place = { garage: "", branch: "", vehicle: "" };
  const both: Place & { detailingOnly: string; stockOnly: string; wash: string } = { garage: "", branch: "", vehicle: "", detailingOnly: "", stockOnly: "", wash: "" };
  let dir = "";
  let card = "";

  async function send(who: Who, place: { garage: string; branch: string }, method: string, handler: Handler, body?: unknown, params: Record<string, string> = {}, query = "") {
    const headers = new Headers({ "user-agent": "CarVolf/1.0 (Android)", "x-forwarded-for": "203.0.113.9", "x-carvolf-surface": "garage", "x-carvolf-garage": place.garage, "x-carvolf-branch": place.branch });
    headers.set("authorization", `Bearer ${users[who].token}`);
    const form = body instanceof FormData;
    if (body !== undefined && !form) headers.set("content-type", "application/json");
    current.headers = headers;
    const res = await handler(new Request(`http://localhost:6003/api/v1/x${query}`, { method, headers, body: body === undefined ? undefined : form ? body : JSON.stringify(body) }), { params: Promise.resolve(params) });
    return { status: res.status, json: await res.json() };
  }
  /** What an app build from before product lines sends; `extra` is what a new one adds. */
  const create = (place: Place, extra: Record<string, unknown> = {}) => send("neha", place, "POST", routes.create, { vehicleId: place.vehicle, odometerIn: "1200", allowSecondOpenJob: true, ...extra });
  const created = async (place: Place, extra: Record<string, unknown> = {}) => {
    const res = await create(place, extra);
    expect(res.status, JSON.stringify(res.json)).toBe(201);
    const id = res.json.data.id as string;
    return { id, line: (await send("neha", place, "GET", routes.card, undefined, { id })).json.data.productKey as string };
  };
  const jobCount = async (garage: string) => (await db.select({ id: schema.job.id }).from(schema.job).where(eq(schema.job.garageId, garage))).length;
  const lines = async (query: string, place: { garage: string; branch: string } = both, who: Who = "neha") => (await send(who, place, "GET", routes.lines, undefined, {}, query)).json.data;
  const priceOf = (data: { services: { id: string; unitPrice: number }[] }) => data.services.find((s) => s.id === both.wash)!.unitPrice;
  const setSize = (carSize: unknown, who: Who = "neha", place: { garage: string; branch: string } = both) => send(who, place, "PUT", routes.size, { carSize }, { id: card });
  const savedSize = async () => (await db.select({ s: schema.vehicle.carSize }).from(schema.vehicle).where(eq(schema.vehicle.id, both.vehicle)))[0]!.s;
  const photoForm = async (fields: Record<string, string>) => {
    const form = new FormData();
    for (const [k, v] of Object.entries(fields)) form.set(k, v);
    const png = await sharp({ create: { width: 8, height: 8, channels: 3, background: "#1c70d4" } }).png().toBuffer();
    form.set("photo", new File([new Uint8Array(png)], "car.png", { type: "image/png" }));
    return form;
  };
  const addPhoto = async (fields: Record<string, string>, who: Who = "neha", place: { garage: string; branch: string } = both) => send(who, place, "POST", routes.photo, await photoForm(fields), { id: card });
  const points = async () => (await db.select().from(schema.workOrderInspectionPoint).where(eq(schema.workOrderInspectionPoint.workOrderId, card))).length;
  const storedFiles = async () => (await readdir(dir, { recursive: true, withFileTypes: true })).filter((e) => e.isFile()).length;

  beforeAll(async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), "product-lines-"));
    Object.assign(process.env, VARS, { LOCAL_UPLOAD_DIR: dir });
    // Local files only: a token in the shell must never send a test photo to the real Blob store.
    delete process.env.BLOB_READ_WRITE_TOKEN;
    const { authFor } = await import("@bms-carvolf/core/server/auth/auth");
    const signIn = (await import("@/app/api/v1/auth/sign-in/route")).POST as Handler;
    routes.me = (await import("@/app/api/v1/me/route")).GET as Handler;
    routes.list = (await import("@/app/api/v1/job-cards/route")).GET as Handler;
    routes.create = (await import("@/app/api/v1/job-cards/route")).POST as Handler;
    routes.card = (await import("@/app/api/v1/job-cards/[id]/route")).GET as Handler;
    routes.options = (await import("@/app/api/v1/options/job-card/route")).GET as Handler;
    routes.lines = (await import("@/app/api/v1/options/job-card-lines/route")).GET as Handler;
    routes.estimate = (await import("@/app/api/v1/options/estimate/route")).GET as Handler;
    routes.size = (await import("@/app/api/v1/job-cards/[id]/car-size/route")).PUT as Handler;
    routes.photo = (await import("@/app/api/v1/job-cards/[id]/photos/route")).POST as Handler;
    routes.addLine = (await import("@/app/api/v1/job-cards/[id]/lines/route")).POST as Handler;
    routes.saveEstimate = (await import("@/app/api/v1/estimates/route")).POST as Handler;
    routes.removePoint = (await import("@/app/api/v1/job-cards/[id]/inspection-points/[pointId]/route")).DELETE as Handler;
    routes.services = (await import("@/app/api/v1/services/route")).GET as Handler;

    const names: Record<Who, string> = { neha: "Neha Joshi", vikram: "Vikram Patil", omkar: "Omkar Shinde" };
    for (const who of Object.keys(names) as Who[]) users[who].id = (await authFor("garage").api.signUpEmail({ body: { email: `${who}-${stamp}@example.test`, password, name: names[who] }, headers: new Headers() })).user.id;

    const [mk] = await db.insert(schema.vehicleMake).values({ name: `ZY Make ${stamp}` }).returning();
    make.id = mk!.id;
    make.model = (await db.insert(schema.vehicleModel).values({ makeId: make.id, name: "Trail", bodyType: "suv" }).returning())[0]!.id;

    const business = async (place: Place, code: string, name: string, people: [Who, string[]][]) => {
      place.garage = (await db.insert(schema.garage).values({ code: `${code}${stamp}`, name, status: "active" }).returning())[0]!.id;
      await db.insert(schema.garageModuleOverride).values(["job_sheets", "check_in", "job_services", "estimates", "settings"].map((moduleKey) => ({ garageId: place.garage, moduleKey, enabled: true })));
      await db.insert(schema.garageSetting).values({ garageId: place.garage, key: "workflow", value: { check_in: true, inspections: false, qc: false } });
      place.branch = (await db.insert(schema.branch).values({ garageId: place.garage, code: "MAIN", name: "Baner", isPrimary: true }).returning())[0]!.id;
      for (const [who, rights] of people) {
        const [r] = await db.insert(schema.role).values({ garageId: place.garage, key: `role_${who}`, name: "Service Advisor", permissions: { job_sheets: rights, check_in: rights, estimates: rights, settings: ["view"] } as never }).returning();
        await db.insert(schema.staff).values({ garageId: place.garage, userId: users[who].id, roleId: r!.id, name: names[who], phone: "+919800000002", employeeCode: `EMP-${who}`, status: "active" });
      }
      const [c] = await db.insert(schema.customer).values({ garageId: place.garage, code: "CU-0001", name: "Ravi Sharma", phone: "+919829012345" }).returning();
      place.vehicle = (await db.insert(schema.vehicle).values({ garageId: place.garage, customerId: c!.id, make: mk!.name, model: "Trail", registrationNo: `MH12${code}1000`, registrationKey: `MH12${code}1000`, qrToken: `qr-${code}-${stamp}` }).returning())[0]!.id;
    };
    const all = ["view", "create", "edit"];
    await business(pune, "PA", "Pune Motors", [["neha", all], ["omkar", all]]);
    await business(gloss, "PB", "Gloss Detailing", [["neha", all]]);
    await business(both, "PC", "Both Lines", [["neha", all], ["vikram", ["view"]]]);

    await db.insert(schema.garageProduct).values([{ garageId: gloss.garage, productKey: "detailing" }, { garageId: both.garage, productKey: "detailing" }]);
    await db.update(schema.garageProduct).set({ enabled: false }).where(and(eq(schema.garageProduct.garageId, gloss.garage), inArray(schema.garageProduct.productKey, ["garage", "inventory"])));
    const narrowed = await db.insert(schema.branch).values([{ garageId: both.garage, code: "DT", name: "Wakad", inheritProducts: false }, { garageId: both.garage, code: "ST", name: "Hinjawadi", inheritProducts: false }]).returning();
    both.detailingOnly = narrowed[0]!.id;
    both.stockOnly = narrowed[1]!.id;
    await db.insert(schema.branchProduct).values([{ garageId: both.garage, branchId: both.detailingOnly, productKey: "detailing" }, { garageId: both.garage, branchId: both.stockOnly, productKey: "inventory" }]);
    both.wash = (await db.insert(schema.garageService).values({ garageId: both.garage, name: "Foam Wash", price: 499_00, minutes: 45, taxRate: 1800, sizePrices: { suv: 799_50, luxury: 1299_00 } }).returning())[0]!.id;
    await db.insert(schema.garageService).values({ garageId: pune.garage, name: "Wheel Alignment", price: 799_00, minutes: 45, taxRate: 1800 });

    for (const who of Object.keys(names) as Who[]) {
      const res = await send(who, pune, "POST", signIn, { email: `${who}-${stamp}@example.test`, password });
      expect(res.status, JSON.stringify(res.json)).toBe(200);
      users[who].token = res.json.data.token;
    }
  });

  afterAll(async () => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    await rm(dir, { recursive: true, force: true });
    const garages = [pune.garage, gloss.garage, both.garage].filter(Boolean);
    if (garages.length) {
      await db.delete(schema.purchaseOrder).where(inArray(schema.purchaseOrder.garageId, garages));
      await db.delete(schema.job).where(inArray(schema.job.garageId, garages));
      await db.delete(schema.stockMovement).where(inArray(schema.stockMovement.garageId, garages));
      await db.delete(schema.staff).where(inArray(schema.staff.garageId, garages));
      await db.delete(schema.garage).where(inArray(schema.garage.id, garages));
    }
    if (make.id) {
      await db.delete(schema.vehicleModel).where(eq(schema.vehicleModel.makeId, make.id));
      await db.delete(schema.vehicleMake).where(eq(schema.vehicleMake.id, make.id));
    }
    const ids = Object.values(users).map((u) => u.id).filter(Boolean);
    if (ids.length) {
      await db.delete(schema.securityEvent).where(inArray(schema.securityEvent.userId, ids));
      await db.delete(schema.user).where(inArray(schema.user.id, ids));
    }
    await pool.end();
  });

  it("leaves a Garage-only business as it was, with the new fields added", async () => {
    expect((await send("neha", pune, "GET", routes.me)).json.data).toMatchObject({ products: ["garage", "inventory"], branchProducts: ["garage", "inventory"] });
    const options = (await send("neha", pune, "GET", routes.options)).json.data;
    expect(options).toMatchObject({ productLines: [{ key: "garage", label: "Garage" }], defaultProductKey: "garage" });
    expect(Object.keys(options)).toEqual(expect.arrayContaining(["sources", "fuelLevels", "staff", "defaultAdvisorId"]));
    const { id, line } = await created(pune);
    expect(line).toBe("garage");
    const rows = (await send("neha", pune, "GET", routes.list)).json.data.rows as { id: string; productKey: string }[];
    expect(rows.map((r) => [r.id, r.productKey])).toEqual([[id, "garage"]]);
    const catalogue = await lines(`?jobCardId=${id}`, pune);
    expect(catalogue).toMatchObject({ pricedBySize: false, services: [{ name: "Wheel Alignment", unitPrice: 799_00 }] });
  });

  it("gives a job without productKey the branch's own line", async () => {
    expect((await created(gloss)).line).toBe("detailing");
    expect((await created({ ...both, branch: both.detailingOnly })).line).toBe("detailing");
    expect((await created(both)).line).toBe("garage"); // two lines: the first
  });

  it("stores the line that was chosen, and offers both where the branch has two", async () => {
    expect((await send("neha", both, "GET", routes.options)).json.data).toMatchObject({ productLines: [{ key: "garage", label: "Garage" }, { key: "detailing", label: "Detailing Studio" }], defaultProductKey: "garage" });
    const made = await created(both, { productKey: "detailing" });
    expect(made.line).toBe("detailing");
    card = made.id;
  });

  it("refuses a line the branch doesn't take, an unknown one, and a branch without job cards", async () => {
    const before = [await jobCount(pune.garage), await jobCount(gloss.garage), await jobCount(both.garage)];
    const wrong = await create(pune, { productKey: "detailing" });
    expect(wrong.status).toBe(409);
    expect(wrong.json.error.message).toBe("This branch doesn't take Detailing Studio jobs. Choose another product line.");
    expect((await create(gloss, { productKey: "garage" })).status).toBe(409);
    expect((await create({ ...both, branch: both.detailingOnly }, { productKey: "garage" })).status).toBe(409);
    const unknown = await create(both, { productKey: "inventory" });
    expect(unknown.status).toBe(422);
    expect(unknown.json.error.fieldErrors).toEqual({ productKey: ["Choose a product line."] });
    expect((await create({ ...both, branch: both.stockOnly })).status).toBe(403);
    expect([await jobCount(pune.garage), await jobCount(gloss.garage), await jobCount(both.garage)]).toEqual(before);
  });

  it("gives a check-in its line the same way", async () => {
    // No route opens a check-in yet; the action runs behind the API's own wrapper, as one would.
    const { apiRoute, fromAction, readJson } = await import("@bms-carvolf/core/server/api/handler");
    const { checkIn } = await import("@bms-carvolf/core/features/check-in/actions");
    const handler = apiRoute(async (request) => fromAction(await checkIn((await readJson(request)) as never))) as Handler;
    const visit = (place: Place, extra = {}) => send("neha", place, "POST", handler, { vehicleId: place.vehicle, odometerIn: "1200", source: "walk_in", complaint: "Wash", allowSecondOpenJob: true, ...extra });
    const lineOf = async (res: Awaited<ReturnType<typeof visit>>) => {
      expect(res.status, JSON.stringify(res.json)).toBe(200);
      return (await db.select({ line: schema.job.productKey }).from(schema.job).where(eq(schema.job.id, res.json.data.id)))[0]!.line;
    };
    expect(await lineOf(await visit(pune))).toBe("garage");
    expect(await lineOf(await visit(gloss))).toBe("detailing");
    expect(await lineOf(await visit(both, { productKey: "detailing" }))).toBe("detailing");
    expect((await visit(pune, { productKey: "detailing" })).status).toBe(409);
  });

  it("prices services for the car: suggested from its model, then as set", async () => {
    const job = (await db.select({ id: schema.workOrder.jobId }).from(schema.workOrder).where(eq(schema.workOrder.id, card)))[0]!.id;
    const estimate = async () => (await send("neha", both, "GET", routes.estimate, undefined, {}, `?jobId=${job}`)).json.data;
    for (const data of [await lines(`?jobCardId=${card}`), await lines(`?vehicleId=${both.vehicle}`), await estimate()]) {
      expect(data).toMatchObject({ carSize: { size: "suv", suggested: true }, pricedBySize: true });
      expect(priceOf(data)).toBe(799_50);
    }
    const noCar = await lines("");
    expect(noCar.carSize).toEqual({ size: null, suggested: false });
    expect(priceOf(noCar)).toBe(499_00);

    expect((await setSize("luxury")).status).toBe(200);
    for (const data of [await lines(`?jobCardId=${card}`), await lines(`?vehicleId=${both.vehicle}`), await estimate()]) {
      expect(data.carSize).toEqual({ size: "luxury", suggested: false });
      expect(priceOf(data)).toBe(1299_00);
    }
    expect((await setSize("sedan")).status).toBe(200);
    expect(priceOf(await lines(`?jobCardId=${card}`))).toBe(499_00); // no sedan price: the service's own
    for (const bad of ["truck", "", null, undefined]) expect((await setSize(bad)).status).toBe(422);
    expect(await savedSize()).toBe("sedan");
  });

  it("bills a stocked part at a branch without Inventory as an outside part, whichever way it is added", async () => {
    const { apiRoute, fromAction, readJson } = await import("@bms-carvolf/core/server/api/handler");
    const { checkIn } = await import("@bms-carvolf/core/features/check-in/actions");
    const { approveCustomerEstimate } = await import("@bms-carvolf/core/features/estimates/actions");
    const [wax] = await db.insert(schema.part).values({ garageId: both.garage, partNumber: "WX-1", name: "Wax", hsnCode: "3405", unit: "tin", sellingPrice: 100_00, taxRate: 1800 }).returning();
    const studio = { ...both, branch: both.detailingOnly };
    const part = { partId: wax!.id, description: "Wax", quantity: "2", unitPrice: "100", taxRate: "1800" };
    const linesOn = async (id: string, place: Place = studio) => (await send("neha", place, "GET", routes.card, undefined, { id })).json.data.lines as Record<string, unknown>[];
    const outside = { kind: "part", description: "Wax (WX-1)", partNumber: null, unit: "tin", availability: null };

    // On Create Job Card, then added to it: alone, and with a service that brings it.
    const { id } = await created(studio, { parts: [part] });
    expect(await linesOn(id)).toEqual([expect.objectContaining(outside)]);
    const add = (body: unknown) => send("neha", studio, "POST", routes.addLine, body, { id });
    for (const body of [
      { kind: "part", partId: wax!.id, quantity: "1", unitPrice: "100" },
      { kind: "service", garageServiceId: both.wash, quantity: "1", unitPrice: "499", parts: [{ partId: wax!.id, quantity: "1" }] },
    ]) {
      const res = await add(body);
      expect(res.status, JSON.stringify(res.json)).toBe(200);
    }
    const parts = (await linesOn(id)).filter((l) => l.kind === "part");
    expect(parts).toEqual([1, 2, 3].map(() => expect.objectContaining(outside)));
    const [stored] = await db.select().from(schema.workOrderLine).where(eq(schema.workOrderLine.id, parts[0]!.id as string));
    expect(stored).toMatchObject({ partId: null, hsnSac: "3405", unitPrice: 100_00, taxRate: 1800, total: 236_00, reservedQuantity: "0.000" });

    // From an approved estimate. The API saves estimates; approving is still the web's action.
    const act = (run: (body: Record<string, unknown>) => Promise<unknown>, body: unknown) => send("neha", studio, "POST", apiRoute(async (request) => fromAction((await run(await readJson(request))) as never)) as Handler, body);
    const visit = await act((b) => checkIn(b as never), { vehicleId: both.vehicle, odometerIn: "1200", source: "walk_in", complaint: "Polish", allowSecondOpenJob: true });
    const estimate = await send("neha", studio, "POST", routes.saveEstimate, { jobId: visit.json.data.id, parts: [part], intent: "send" });
    expect(estimate.status, JSON.stringify(estimate.json)).toBe(201);
    const approved = await act((b) => approveCustomerEstimate(b.id as string), { id: estimate.json.data.id });
    expect(approved.status, JSON.stringify(approved.json)).toBe(200);
    expect(await linesOn(approved.json.data.workOrderId)).toEqual([expect.objectContaining(outside)]);

    const stock = async () => [
      (await db.select().from(schema.stockMovement).where(eq(schema.stockMovement.garageId, both.garage))).length,
      (await db.select().from(schema.purchaseOrder).where(eq(schema.purchaseOrder.garageId, both.garage))).length,
    ];
    expect(await stock()).toEqual([0, 0]);

    // The branch that uses Inventory still takes it from the catalogue, and orders it.
    const main = await created(both, { parts: [part] });
    expect(await linesOn(main.id, both)).toEqual([expect.objectContaining({ description: "Wax", partNumber: "WX-1", availability: expect.any(String) })]);
    expect((await stock())[1]).toBe(1);
  });

  it("lists size prices with the garage's services", async () => {
    expect((await send("neha", both, "GET", routes.services)).json.data.services).toEqual([expect.objectContaining({ name: "Foam Wash", price: 499_00, sizePrices: { suv: 799_50, luxury: 1299_00 } })]);
  });

  it("adds before and after photos, shown with their phase and removed like any point", async () => {
    expect((await addPhoto({ phase: "before", area: "Bonnet" })).status).toBe(201);
    expect((await addPhoto({ phase: "after" })).status).toBe(201);
    const during = await addPhoto({ phase: "during" });
    expect([during.status, during.json.error.fieldErrors]).toEqual([422, { phase: ["Choose before or after."] }]);
    const noPhoto = new FormData();
    noPhoto.set("phase", "before");
    expect((await send("neha", both, "POST", routes.photo, noPhoto, { id: card })).status).toBe(422);
    expect((await send("neha", both, "POST", routes.photo, { phase: "before" }, { id: card })).status).toBe(400);
    const shown = (await send("neha", both, "GET", routes.card, undefined, { id: card })).json.data.inspectionPoints as { id: string; phase: string; title: string; photoUrl: string }[];
    expect(shown.map((p) => [p.phase, p.title])).toEqual([["before", "Before: Bonnet"], ["after", "After"]]);
    expect(shown.every((p) => p.photoUrl.includes(`garages/${both.garage}/inspection/`))).toBe(true);
    expect(await storedFiles()).toBe(2);
    expect((await send("neha", both, "DELETE", routes.removePoint, undefined, { id: card, pointId: shown[1]!.id })).status).toBe(200);
    expect([await points(), await storedFiles()]).toEqual([1, 1]);
  });

  it("refuses the size and photos to someone who can only view job cards", async () => {
    expect((await setSize("suv", "vikram")).status).toBe(403);
    expect((await addPhoto({ phase: "before" }, "vikram")).status).toBe(403);
    expect([await savedSize(), await points()]).toEqual(["sedan", 1]);
  });

  it("keeps another business's job card, vehicle and prices out of reach", async () => {
    // Asking for the other garage by header doesn't get Omkar in: they stay in Pune Motors.
    for (const place of [pune, both]) {
      expect((await setSize("suv", "omkar", place)).status).toBe(409);
      expect((await addPhoto({ phase: "before" }, "omkar", place)).status).toBe(409);
      expect((await send("omkar", place, "GET", routes.card, undefined, { id: card })).status).toBe(404);
      expect((await send("omkar", place, "GET", routes.lines, undefined, {}, `?jobCardId=${card}`)).status).toBe(404);
      const data = await lines(`?vehicleId=${both.vehicle}`, place, "omkar");
      expect(data.carSize).toEqual({ size: null, suggested: false });
      expect(data.services.map((s: { name: string }) => s.name)).toEqual(["Wheel Alignment"]);
    }
    expect([await savedSize(), await points(), await storedFiles()]).toEqual(["sedan", 1, 1]);
  });

  it("refuses the size and photos once the job card is locked", async () => {
    await db.update(schema.workOrder).set({ isLocked: true, status: "completed" }).where(eq(schema.workOrder.id, card));
    expect((await setSize("suv")).status).toBe(409);
    expect((await addPhoto({ phase: "after" })).status).toBe(409);
    expect([await savedSize(), await points(), await storedFiles()]).toEqual(["sedan", 1, 1]);
  });
});
