import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { and, eq, inArray } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "@bms-carvolf/database/schema";

/*
 * Settings → Services through the mobile API: the real sign-in and every /api/v1/services route
 * against the test database. The rules themselves are in services.test.ts.
 */
const h = vi.hoisted(() => ({ headers: new Headers(), revalidateTag: vi.fn(), updateTag: vi.fn() }));
vi.mock("next/headers", () => ({
  headers: async () => h.headers,
  cookies: async () => ({ get: () => undefined, getAll: () => [], has: () => false, set: () => undefined, delete: () => undefined }),
}));
vi.mock("next/cache", () => ({ cacheLife: () => undefined, cacheTag: () => undefined, updateTag: h.updateTag, revalidateTag: h.revalidateTag, revalidatePath: () => undefined }));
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
type Who = "admin" | "viewer" | "advisor";
type Service = { id: string; name: string; category: string | null; price: number; minutes: number; isActive: boolean; parts: { partId: string; quantity: string }[] };

describe.skipIf(!url)("services through the mobile API (integration)", () => {
  const pool = new Pool({ connectionString: url, max: 1 });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  const stamp = Date.now().toString().slice(-8);
  const password = `Services-api-${stamp}`;
  const users: Record<Who, { id: string; token: string }> = { admin: { id: "", token: "" }, viewer: { id: "", token: "" }, advisor: { id: "", token: "" } };
  const ids = { a: "", b: "", branch: "", customer: "", other: "", copy: "", oil: "", filter: "", foreignPart: "", master: "", masterCategory: "" };
  const routes = {} as Record<"signIn" | "list" | "create" | "update" | "remove" | "status" | "rename" | "removeCategory" | "options" | "jobCardOptions", Handler>;

  async function send(who: Who | null, method: string, handler: Handler, path: string, body?: unknown, id = "") {
    const headers = new Headers({ "user-agent": "CarVolf/1.0 (Android)", "x-forwarded-for": "203.0.113.9", "x-carvolf-surface": "garage" });
    if (who) headers.set("authorization", `Bearer ${users[who].token}`);
    if (body !== undefined) headers.set("content-type", "application/json");
    h.headers = headers;
    const res = await handler(new Request(`http://localhost:6003/api/v1/${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), { params: Promise.resolve({ id }) });
    return { status: res.status, json: await res.json() };
  }
  const form = (over: Record<string, unknown> = {}) => ({ name: "Wheel Alignment", category: "Mechanical", sacCode: "9987", price: "799", minutes: "45", timeUnit: "min", taxRate: "1800", isActive: true, ...over });
  const create = (over: Record<string, unknown> = {}, who: Who = "admin") => send(who, "POST", routes.create, "services", form(over));
  const update = (id: string, body: unknown, who: Who = "admin") => send(who, "PUT", routes.update, `services/${id}`, body, id);
  const remove = (id: string, who: Who = "admin") => send(who, "DELETE", routes.remove, `services/${id}`, undefined, id);
  const setStatus = (id: string, body: unknown, who: Who = "admin") => send(who, "POST", routes.status, `services/${id}/status`, body, id);
  const rename = (body: unknown, who: Who = "admin") => send(who, "POST", routes.rename, "services/categories/rename", body);
  const removeCategory = (body: unknown, who: Who = "admin") => send(who, "POST", routes.removeCategory, "services/categories/delete", body);
  const list = (who: Who = "admin") => send(who, "GET", routes.list, "services");
  const options = (who: Who = "admin") => send(who, "GET", routes.options, "options/service");
  const listed = async () => (await list()).json.data.services as Service[];
  const picked = async () => ((await send("admin", "GET", routes.jobCardOptions, "options/job-card-lines")).json.data.services as { id: string }[]).map((s) => s.id);
  const added = async (over: Record<string, unknown>) => {
    const res = await create(over);
    expect(res.status, JSON.stringify(res.json)).toBe(201);
    return res.json.data.id as string;
  };
  const row = async (id: string) => (await db.select().from(schema.garageService).where(eq(schema.garageService.id, id)))[0];
  const switchServices = (enabled: boolean) =>
    db.update(schema.garageModuleOverride).set({ enabled }).where(and(eq(schema.garageModuleOverride.garageId, ids.a), eq(schema.garageModuleOverride.moduleKey, "job_services")));
  const everyWrite = (who: Who, id: string) => [
    () => create({ name: "Refused" }, who),
    () => update(id, form({ name: "Refused" }), who),
    () => setStatus(id, { active: false }, who),
    () => remove(id, who),
    () => rename({ from: "Detailing", to: "Refused" }, who),
    () => removeCategory({ name: "Detailing" }, who),
  ];

  beforeAll(async () => {
    Object.assign(process.env, VARS);
    const { authFor } = await import("@bms-carvolf/core/server/auth/auth");
    const service = await import("@/app/api/v1/services/[id]/route");
    const services = await import("@/app/api/v1/services/route");
    routes.signIn = (await import("@/app/api/v1/auth/sign-in/route")).POST as Handler;
    routes.list = services.GET as Handler;
    routes.create = services.POST as Handler;
    routes.update = service.PUT as unknown as Handler;
    routes.remove = service.DELETE as unknown as Handler;
    routes.status = (await import("@/app/api/v1/services/[id]/status/route")).POST as unknown as Handler;
    routes.rename = (await import("@/app/api/v1/services/categories/rename/route")).POST as Handler;
    routes.removeCategory = (await import("@/app/api/v1/services/categories/delete/route")).POST as Handler;
    routes.options = (await import("@/app/api/v1/options/service/route")).GET as Handler;
    routes.jobCardOptions = (await import("@/app/api/v1/options/job-card-lines/route")).GET as Handler;

    const [a, b] = await db
      .insert(schema.garage)
      .values([
        { code: `SPA${stamp}`, name: "Shree Ganesh Motors", status: "active" },
        { code: `SPB${stamp}`, name: "Balaji Auto Works", status: "active" },
      ])
      .returning();
    ids.a = a!.id;
    ids.b = b!.id;
    await db.insert(schema.garageModuleOverride).values(["job_sheets", "job_services", "settings"].map((moduleKey) => ({ garageId: ids.a, moduleKey, enabled: true })));
    const [br] = await db.insert(schema.branch).values({ garageId: ids.a, code: "MAIN", name: "Baner", isPrimary: true }).returning();
    ids.branch = br!.id;
    const [c] = await db.insert(schema.customer).values({ garageId: ids.a, code: "CU-0001", name: "Rahul Sharma", phone: "+919820125544" }).returning();
    ids.customer = c!.id;

    const people: [Who, string, Record<string, string[]>][] = [
      ["admin", "Mahesh Sharma", { settings: ["view", "settings"], job_sheets: ["view", "create", "edit"] }],
      ["viewer", "Neha Joshi", { settings: ["view", "create", "edit"] }],
      ["advisor", "Amit Verma", { job_sheets: ["view", "create", "edit"] }],
    ];
    for (const [i, [who, name, permissions]] of people.entries()) {
      const email = `services-api-${who}-${stamp}@example.test`;
      users[who].id = (await authFor("garage").api.signUpEmail({ body: { email, password, name }, headers: new Headers() })).user.id;
      const [r] = await db.insert(schema.role).values({ garageId: ids.a, key: `svc_${who}`, name: who, permissions: permissions as never }).returning();
      await db.insert(schema.staff).values({ garageId: ids.a, userId: users[who].id, roleId: r!.id, name, phone: `+91980000010${i}`, employeeCode: `EMP-${i}`, status: "active" });
      const signedIn = await send(null, "POST", routes.signIn, "auth/sign-in", { email, password });
      expect(signedIn.status, JSON.stringify(signedIn.json)).toBe(200);
      users[who].token = signedIn.json.data.token;
    }

    const [cat] = await db.insert(schema.serviceCategory).values({ name: `ZZ Api ${stamp}` }).returning();
    const [m] = await db.insert(schema.serviceMaster).values({ categoryId: cat!.id, name: "Oil Change", defaultPrice: 499_00, defaultMinutes: 60 }).returning();
    const [copy, other] = await db
      .insert(schema.garageService)
      .values([
        { garageId: ids.a, serviceMasterId: m!.id, name: "Oil Change", category: "Detailing", price: 499_00, minutes: 60 },
        { garageId: ids.b, serviceMasterId: null, name: "Interior Cleaning", category: "Detailing", price: 900_00, minutes: 90 },
      ])
      .returning();
    ids.copy = copy!.id;
    ids.master = m!.id;
    ids.masterCategory = cat!.id;
    ids.other = other!.id;
    const parts = await db
      .insert(schema.part)
      .values([
        { garageId: ids.a, partNumber: "EO-1", name: "Engine Oil 5W-30", unit: "litre", sellingPrice: 500_00 },
        { garageId: ids.a, partNumber: "OF-1", name: "Oil Filter", sellingPrice: 250_00 },
        { garageId: ids.b, partNumber: "BX-1", name: "Another Garage's Part", sellingPrice: 100_00 },
      ])
      .returning();
    [ids.oil, ids.filter, ids.foreignPart] = parts.map((p) => p.id) as [string, string, string];
  });
  beforeEach(() => {
    h.revalidateTag.mockClear();
    h.updateTag.mockClear();
  });

  afterAll(async () => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    const userIds = Object.values(users).map((u) => u.id).filter(Boolean);
    if (ids.a) {
      await db.delete(schema.activityLog).where(inArray(schema.activityLog.garageId, [ids.a, ids.b]));
      await db.delete(schema.staff).where(eq(schema.staff.garageId, ids.a));
      await db.delete(schema.garage).where(inArray(schema.garage.id, [ids.a, ids.b]));
    }
    if (ids.master) {
      await db.delete(schema.serviceMaster).where(eq(schema.serviceMaster.id, ids.master));
      await db.delete(schema.serviceCategory).where(eq(schema.serviceCategory.id, ids.masterCategory));
    }
    if (userIds.length) {
      await db.delete(schema.securityEvent).where(inArray(schema.securityEvent.userId, userIds));
      await db.delete(schema.user).where(inArray(schema.user.id, userIds));
    }
    await pool.end();
  });

  it("starts empty: no old CarVolf copy and nothing of another garage's", async () => {
    const res = await list();
    expect(res.status, JSON.stringify(res.json)).toBe(200);
    expect(res.json.data).toEqual({ canEdit: true, services: [] });
  });

  it("refuses everyone who isn't signed in", async () => {
    expect((await send(null, "GET", routes.list, "services")).status).toBe(401);
    expect((await send(null, "POST", routes.create, "services", form())).status).toBe(401);
  });

  it("shows the list read-only to Settings V, and to nobody without it", async () => {
    const id = await added({ name: "Brake Service" });
    const seen = await list("viewer");
    expect(seen.json.data).toMatchObject({ canEdit: false, services: [{ id, name: "Brake Service", price: 799_00, minutes: 45, taxRate: 1800, isActive: true, parts: [] }] });
    for (const write of everyWrite("viewer", id)) expect(await write()).toMatchObject({ status: 403, json: { error: { code: "forbidden" } } });
    expect((await options("viewer")).status).toBe(403);
    expect((await list("advisor")).status).toBe(403);
    for (const write of everyWrite("advisor", id)) expect((await write()).status).toBe(403);
    expect(await row(id)).toMatchObject({ name: "Brake Service", isActive: true });
  });

  it("answers 403 to everything while Services is off, and keeps what was there", async () => {
    const id = await added({ name: "Switched Off Test" });
    await switchServices(false);
    try {
      const off = { status: 403, json: { error: { code: "forbidden", message: "Services aren't turned on for this garage. Ask CarVolf to turn them on." } } };
      expect(await list()).toMatchObject(off);
      expect(await list("viewer")).toMatchObject(off);
      expect(await options()).toMatchObject(off);
      for (const write of everyWrite("admin", id)) expect(await write()).toMatchObject(off);
    } finally {
      await switchServices(true);
    }
    expect((await listed()).some((s) => s.id === id)).toBe(true);
  });

  it("refuses another garage's service, CarVolf's old copy and a malformed id", async () => {
    for (const id of [ids.other, ids.copy]) {
      expect((await update(id, form({ name: "Taken Over" }))).status).toBe(409);
      expect((await setStatus(id, { active: false })).status).toBe(409);
      expect((await remove(id)).status).toBe(409);
    }
    // "Detailing" is only on the copy and on the other garage's service.
    expect((await rename({ from: "Detailing", to: "Mine" })).status).toBe(409);
    expect((await removeCategory({ name: "Detailing" })).status).toBe(409);
    expect(await row(ids.other)).toMatchObject({ name: "Interior Cleaning", category: "Detailing", isActive: true, deletedAt: null });
    expect(await row(ids.copy)).toMatchObject({ name: "Oil Change", category: "Detailing", isActive: true, deletedAt: null });
    for (const res of [await update("nope", form()), await remove("nope"), await setStatus("nope", { active: true })]) expect(res.status).toBe(404);
  });

  it("answers the web form's messages by field", async () => {
    const errors = async (over: Record<string, unknown>) => {
      const res = await create(over);
      expect(res.status, JSON.stringify(res.json)).toBe(422);
      return res.json.error.fieldErrors;
    };
    expect(await errors({ name: " ", price: "", sacCode: "12", minutes: "4", taxRate: "1700" })).toMatchObject({ name: ["Enter the service name."], sacCode: ["SAC is 4 to 8 digits, e.g. 9987."], taxRate: ["Choose a GST rate."] });
    expect(await errors({ minutes: "4" })).toEqual({ minutes: ["Enter a time between 5 minutes and 240 hours."] });
    expect(await errors({ minutes: "1.333", timeUnit: "hr" })).toEqual({ minutes: ["Enter hours as a number, e.g. 2 or 1.5."] });
    await added({ name: "Taken Name" });
    expect(await errors({ name: "taken NAME" })).toEqual({ name: ["You already have a service with this name. Edit that one instead."] });
  });

  it("adds, edits and switches a service, clearing the pickers' cached list each time", async () => {
    const cleared = () => {
      expect(h.revalidateTag).toHaveBeenCalledWith(`garage:${ids.a}:services`, { expire: 0 });
      expect(h.updateTag).not.toHaveBeenCalled();
      h.revalidateTag.mockClear();
    };
    const id = await added({ name: "Injector Cleaning", price: "1,499.50", minutes: "1.5", timeUnit: "hr" });
    cleared();
    expect(await row(id)).toMatchObject({ price: 149950, minutes: 90 });
    expect(await picked()).toContain(id);

    expect(await update(id, form({ name: "Injector Cleaning", price: "1600" }))).toMatchObject({ status: 200, json: { message: "Injector Cleaning saved." } });
    cleared();
    expect(await row(id)).toMatchObject({ price: 1600_00, minutes: 45 });

    expect(await setStatus(id, { active: false })).toMatchObject({ status: 200, json: { data: null, message: "Injector Cleaning is off." } });
    cleared();
    expect(await picked()).not.toContain(id);
    expect((await listed()).find((s) => s.id === id)).toMatchObject({ isActive: false });
  });

  it("refuses half a form, so nothing is reset by leaving it out", async () => {
    const id = await added({ name: "Half Form", isActive: false });
    // undefined leaves the key out of the JSON.
    expect(await update(id, form({ name: "Half Form", isActive: undefined }))).toMatchObject({ status: 400, json: { error: { message: "Send the whole form. Missing: isActive." } } });
    expect((await setStatus(id, { active: "yes" })).status).toBe(400);
    expect((await row(id))!.isActive).toBe(false);
  });

  it("offers this garage's parts, and keeps the ones set on a service with their quantities", async () => {
    const offered = (await options()).json.data;
    expect(offered.gstRates).toEqual([0, 500, 1200, 1800, 2800]);
    expect(offered.parts).toEqual([
      { id: ids.oil, name: "Engine Oil 5W-30", partNumber: "EO-1", category: null, unit: "litre" },
      { id: ids.filter, name: "Oil Filter", partNumber: "OF-1", category: null, unit: "nos" },
    ]);
    const parts = async (id: string) => (await listed()).find((s) => s.id === id)!.parts;
    const id = await added({ name: "Full Service", parts: [{ partId: ids.oil, quantity: "3.5" }, { partId: ids.filter, quantity: "1" }] });
    const both = [{ partId: ids.oil, quantity: "3.500" }, { partId: ids.filter, quantity: "1.000" }];
    expect(await parts(id)).toEqual(both);
    expect((await update(id, form({ name: "Full Service" }))).status).toBe(200); // parts left out: they stay
    expect(await parts(id)).toEqual(both);

    const refused = async (list: unknown) => (await update(id, form({ name: "Full Service", parts: list }))).json.error.fieldErrors;
    expect(await refused([{ partId: ids.oil, quantity: "1" }, { partId: ids.foreignPart, quantity: "1" }])).toEqual({ "parts.1.partId": ["A part is no longer in your inventory. Choose again."] });
    expect(await refused([{ partId: ids.oil, quantity: "1" }, { partId: ids.oil, quantity: "2" }])).toEqual({ "parts.1.partId": ["This part is already listed."] });
    expect(await refused([{ partId: ids.oil, quantity: "0" }])).toEqual({ "parts.0.quantity": ["Enter a quantity above 0, e.g. 1 or 3.5."] });
    expect(await parts(id)).toEqual(both);
    expect((await update(id, form({ name: "Full Service", parts: [] }))).status).toBe(200);
    expect(await parts(id)).toEqual([]);
  });

  it("deletes an unused service, and archives one an invoice uses", async () => {
    const unused = await added({ name: "AC Gas Refill" });
    expect(await remove(unused)).toMatchObject({ status: 200, json: { data: { archived: false }, message: "AC Gas Refill deleted." } });
    expect(await row(unused)).toBeUndefined();

    const used = await added({ name: "Clutch Overhaul" });
    const [inv] = await db.insert(schema.invoice).values({ garageId: ids.a, branchId: ids.branch, customerId: ids.customer, customerName: "Rahul Sharma" }).returning();
    await db.insert(schema.invoiceLine).values({ invoiceId: inv!.id, kind: "service", garageServiceId: used, description: "Clutch Overhaul", unitPrice: 6500_00, taxableAmount: 6500_00, total: 7670_00 });
    expect(await remove(used)).toMatchObject({ status: 200, json: { data: { archived: true }, message: "Clutch Overhaul deleted. Job cards, estimates and invoices that use it keep it." } });
    expect((await row(used))!.deletedAt).not.toBeNull();
    expect((await listed()).some((s) => s.id === used)).toBe(false);
    expect(await picked()).not.toContain(used);
    expect((await remove(used)).status).toBe(409);
    await db.delete(schema.invoice).where(eq(schema.invoice.id, inv!.id));
  });

  it("renames and deletes a category, keeping its services", async () => {
    const id = await added({ name: "Foam Wash", category: "Washing" });
    expect((await rename({ from: "Washing", to: "mechanical" })).json.error.fieldErrors).toEqual({ to: ["You already have a category called mechanical."] });
    expect((await rename({ from: "Washing", to: "" })).status).toBe(422);
    expect(await rename({ from: "Washing", to: "Car Care" })).toMatchObject({ status: 200, json: { message: "Washing is now Car Care." } });
    expect((await row(id))!.category).toBe("Car Care");
    expect(await removeCategory({ name: "Car Care" })).toMatchObject({ status: 200, json: { message: "Car Care deleted. Its services are under Other Services." } });
    expect((await row(id))!.category).toBeNull();
    expect((await removeCategory({})).status).toBe(409);
  });
});
