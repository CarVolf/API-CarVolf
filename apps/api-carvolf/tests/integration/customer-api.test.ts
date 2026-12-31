import path from "node:path";
import { exportJWK, generateKeyPair, SignJWT, type JWTPayload } from "jose";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq, inArray, like, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { NextRequest } from "next/server";
import { Pool } from "pg";
import * as schema from "@bms-carvolf/database/schema";
import { sourceFiles } from "../guardrails/files";

/*
 * The customer API (docs/architecture/customer-api-v1.md) through the proxy and the real routes, with
 * the real sign-in, rate limiter and database. The parallel cases need a real Postgres: PGlite runs
 * one query at a time, so there they pass without proving anything.
 */
const h = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock("next/headers", () => ({
  headers: async () => h.headers,
  cookies: async () => ({ get: () => undefined, getAll: () => [], has: () => false, set: () => undefined, delete: () => undefined }),
}));
vi.mock("next/cache", () => ({ cacheLife: () => undefined, cacheTag: () => undefined, updateTag: () => undefined, revalidateTag: () => undefined, revalidatePath: () => undefined }));
vi.mock("next/server", async (original) => ({ ...(await original<typeof import("next/server")>()), connection: async () => undefined }));

const url = process.env.TEST_DATABASE_URL;
const VARS = {
  APP_SURFACE: "api",
  CONSOLE_BETTER_AUTH_SECRET: "console-only-test-secret-not-the-garage-one-0000",
  CONSOLE_APP_URL: "http://localhost:3001",
  LINK_SIGNING_SECRET: "link-signing-test-secret-shared-by-both-0000000",
  MOBILE_API_ENABLED: "true",
  CONSOLE_API_ENABLED: "true",
  CUSTOMER_API_ENABLED: "true",
  BACKUP_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString("base64"),
  CUSTOMER_WEB_KEY: "customer-website-test-key-not-used-elsewhere-000",
  CUSTOMER_AUTH_SECRET: "customer-only-test-secret-not-a-staff-one-00000",
  CUSTOMER_GOOGLE_CLIENT_ID: "web-client.apps.googleusercontent.test",
  RESEND_API_KEY: "test-key-nothing-is-sent",
  EMAIL_FROM: "CarVolf <no-reply@example.test>",
};
const GOOGLE_KEYS = "https://www.googleapis.com/oauth2/v3/certs";
const RESEND = "https://api.resend.com/emails";
const saved = Object.fromEntries(Object.keys(VARS).map((k) => [k, process.env[k]]));

const API = path.resolve(import.meta.dirname, "../../src/app/api");
const BASE = "/api/customer/v1";
const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;
type Handler = (request: Request, route: { params: Promise<Record<string, string>> }) => Promise<Response>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- answers are checked field by field below
type Answer = { status: number; json: any; headers: Headers };

const files = sourceFiles(API).filter((f) => path.basename(f) === "route.ts");
/** Every route on disk with its path pattern, most specific first. */
const table = files
  .map((file) => ({ file, pattern: `/api/${path.relative(API, path.dirname(file)).split(path.sep).join("/")}` }))
  .sort((a, b) => a.pattern.split("[").length - b.pattern.split("[").length);
const load = (file: string) => import(/* @vite-ignore */ file) as Promise<Partial<Record<string, Handler>>>;
const DUMMY = "00000000-0000-4000-8000-000000000000";

function match(pathname: string) {
  for (const { file, pattern } of table) {
    const names: string[] = [];
    const re = new RegExp(`^${pattern.replace(/\[(?:\.\.\.)?(\w+)\]/g, (_m, n: string) => (names.push(n), pattern.includes("...") ? "(.+)" : "([^/]+)"))}$`);
    const m = re.exec(pathname);
    if (m) return { file, params: Object.fromEntries(names.map((n, i) => [n, m[i + 1]!])) };
  }
  throw new Error(`No route for ${pathname}`);
}

type Init = { token?: string; body?: unknown; headers?: Record<string, string>; ip?: string };
/** One request as CarVolf-API serves it: proxy first, then the route it names. */
async function call(method: string, pathname: string, init: Init = {}): Promise<Answer> {
  const { proxy } = await import("@/proxy");
  const sent = new Headers({ "user-agent": "CarVolf/1.0 (Android)", "x-forwarded-for": init.ip ?? "203.0.113.20", ...init.headers });
  if (init.token) sent.set("authorization", `Bearer ${init.token}`);
  const passed = proxy(new NextRequest(`http://localhost:6003${pathname}`, { method, headers: sent }));
  if (passed.status >= 300) return { status: passed.status, json: null, headers: passed.headers };
  const headers = new Headers(sent);
  for (const [k, v] of passed.headers) if (k.startsWith("x-middleware-request-")) headers.set(k.slice("x-middleware-request-".length), v);
  if (init.body !== undefined) headers.set("content-type", "application/json");
  h.headers = headers;
  const { file, params } = match(pathname.replace(/^\/(garage|console)(?=\/api)/, ""));
  const handler = (await load(file))[method];
  if (!handler) throw new Error(`${method} ${pathname} isn't served`);
  const res = await handler(new Request(`http://localhost:6003${pathname}`, { method, headers, body: init.body === undefined ? undefined : JSON.stringify(init.body) }), { params: Promise.resolve(params) });
  const text = await res.text();
  return { status: res.status, json: text.startsWith("{") ? JSON.parse(text) : text, headers: res.headers };
}

/** An India day `n` days ahead that isn't a Sunday (closed) or the holiday, at `time`. */
function ahead(n: number, time = "10:00", weekday?: number): string {
  for (let i = n; ; i++) {
    const day = new Date(Date.now() + 330 * 60_000 + i * 864e5);
    if (weekday === undefined ? day.getUTCDay() !== 0 : day.getUTCDay() === weekday) return `${day.toISOString().slice(0, 10)}T${time}`;
  }
}

describe.skipIf(!url)("customer API (integration)", () => {
  const pool = new Pool({ connectionString: url, max: 2 });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  const stamp = String(Date.now()).slice(-7);
  const password = `Customer-api-${stamp}`;
  let people = 0;
  let ips = 0;
  let staffToken = "";
  let staffUser = "";
  const garages: Record<string, string> = {};
  const ids = { cityId: "", main: "", second: "", service: "", hiddenService: "", offService: "" };
  const info = vi.spyOn(console, "info");

  /** The two services the sign-in calls. Nothing leaves this machine: any other address is refused. */
  const outside = { mail: [] as { to: string; subject: string; text: string }[], resend: null as null | (() => Response), googleKeys: null as null | (() => Response), jwk: {} as object };
  const outbound = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const to = input instanceof Request ? input.url : String(input);
    if (to === GOOGLE_KEYS) return outside.googleKeys?.() ?? Response.json({ keys: [outside.jwk] });
    if (to !== RESEND) throw new Error(`Unexpected request to ${to}`);
    if (outside.resend) return outside.resend();
    const mail = JSON.parse(String(init!.body)) as { to: string[]; subject: string; text: string };
    outside.mail.push({ ...mail, to: mail.to[0]! });
    return Response.json({ id: `test-${outside.mail.length}` });
  });

  /** An address and a mobile no other test uses. */
  const newEmail = () => `customer-${stamp}-${people++}@example.test`;
  const newMobile = () => `9${stamp.slice(-6)}${String(people++).padStart(3, "0")}`;
  const newIp = () => `198.51.100.${(ips++ % 250) + 1}`;
  const lastCode = (email: string) => /: (\d{6})$/m.exec(outside.mail.filter((m) => m.to === email).at(-1)?.text ?? "")?.[1] ?? "";
  const askCode = async (email: string, ip = newIp()) => {
    const r = await call("POST", `${BASE}/auth/code`, { body: { email }, ip });
    return { ...r, code: lastCode(email) };
  };
  const verify = (email: string, code: string, ip = newIp()) => call("POST", `${BASE}/auth/verify`, { body: { email, code }, ip });
  const accountsOf = (email: string) => db.select().from(schema.customerAccount).where(eq(schema.customerAccount.email, email));
  const wrong = (code: string) => String((Number(code) + 1) % 1_000_000).padStart(6, "0");

  type Person = { email: string; mobile: string; token: string; vehicleId: string; id: string };
  async function person(name = "Ramesh Sharma", email = newEmail(), mobile = newMobile()): Promise<Person> {
    const { code } = await askCode(email);
    const token = (await verify(email, code)).json.data.token as string;
    expect((await call("PATCH", `${BASE}/me`, { token, body: { name, mobile, consentVersion: "2026-12-31" } })).status).toBe(200);
    const car = await call("POST", `${BASE}/vehicles`, { token, body: { registration: "RJ 14 CB 7781", make: "Maruti Suzuki", model: "Swift VXi", fuel: "Petrol" } });
    return { email, mobile, token, vehicleId: car.json.data.id, id: (await accountsOf(email))[0]!.id };
  }
  const booking = (p: Person, over: Record<string, unknown> = {}) => ({ garageId: garages.open, vehicleId: p.vehicleId, serviceIds: [ids.service], preferredTime: ahead(2), ...over });
  const request = (p: Person, over: Record<string, unknown> = {}, key: string = crypto.randomUUID()) =>
    call("POST", `${BASE}/appointments`, { token: p.token, body: booking(p, over), headers: { "idempotency-key": key } });
  const linkOf = async (p: Person, garageId = garages.open!) => (await db.select().from(schema.customerLink).where(and(eq(schema.customerLink.customerAccountId, p.id), eq(schema.customerLink.garageId, garageId))))[0];
  const search = async (p: Person, body: unknown = { query: stamp }) => (await call("POST", `${BASE}/garages/search`, { token: p.token, body })).json.data as { id: string; name: string }[];

  /** The garage's side, through its own service code, as the staff member. */
  async function asStaff<T>(work: (tx: never, ctx: never, service: typeof import("@bms-carvolf/core/features/appointments/service")) => Promise<T>): Promise<T> {
    const service = await import("@bms-carvolf/core/features/appointments/service");
    const branches = [{ id: ids.main }, { id: ids.second }];
    const ctx = { user: { id: staffUser, name: "Sunita Rao", email: "" }, garage: { id: garages.open, name: "", code: `CAO${stamp}`, status: "active" }, staff: { id: "", name: "Sunita Rao", roleKey: "garage_admin", roleName: "Garage Admin" }, branch: branches[0], branches };
    return db.transaction((tx) => work(tx as never, ctx as never, service));
  }
  const slot = (at: string) => ({ date: at.slice(0, 10), time: at.slice(11) });

  beforeAll(async () => {
    Object.assign(process.env, VARS);
    const [state] = await db.insert(schema.state).values({ name: `Test State ${stamp}`, code: `T${stamp}`, gstCode: `T${stamp}` }).returning();
    const [city] = await db.insert(schema.city).values({ stateId: state!.id, name: `Jaipur${stamp}` }).returning();
    ids.cityId = city!.id;

    const on = { preferences: { onlineBookings: true }, services: ["General Service", "AC Service"], owner: { name: "OWNER-SECRET" } };
    const make = async (key: string, over: Partial<typeof schema.garage.$inferInsert> = {}, opts: { modules?: string[]; branch?: "active" | "disabled" | "none" } = {}) => {
      const [g] = await db.insert(schema.garage).values({ code: `C${key.slice(0, 5).toUpperCase()}${stamp}`, name: `${key} Motors ${stamp}`, status: "active", phone: "+911410000001", gstin: "GSTIN-SECRET", profile: on, ...over }).returning();
      garages[key] = g!.id;
      const modules = opts.modules ?? ["appointments"];
      if (modules.length) await db.insert(schema.garageModuleOverride).values(modules.map((moduleKey) => ({ garageId: g!.id, moduleKey, enabled: true })));
      if (opts.branch === "none") return "";
      const [b] = await db.insert(schema.branch).values({ garageId: g!.id, code: "MAIN", name: "Main", isPrimary: true, addressLine1: "Plot 14, Tonk Road", addressLine2: `Malviya${stamp}`, cityId: ids.cityId, pincode: "302017", status: opts.branch ?? "active", details: { bank: { accountNumber: "BANK-SECRET" } } }).returning();
      return b!.id;
    };
    ids.main = await make("open", {}, { modules: ["appointments", "job_services"] });
    await make("trial", { status: "trial" });
    // Each hidden for one reason only.
    await make("pending", { status: "pending" });
    await make("suspended", { status: "suspended" });
    await make("archived", { deletedAt: new Date() });
    await make("bookingsOff", { profile: { preferences: { onlineBookings: false, publicListing: true } } });
    await make("profileEmpty", { profile: {} });
    await make("noModule", {}, { modules: [] });
    await make("noBranch", {}, { branch: "none" });
    await make("branchClosed", {}, { branch: "disabled" });
    // The plan lists Appointments, but CarVolf hasn't turned it on for this garage.
    await make("planOnly", {}, { modules: [] });
    const [plan] = await db.insert(schema.plan).values({ code: `cust${stamp}`, name: `Customer Test ${stamp}` }).returning();
    await db.insert(schema.planModule).values({ planId: plan!.id, moduleKey: "appointments" });
    await db.insert(schema.garageSubscription).values({ garageId: garages.planOnly!, planId: plan!.id, status: "active", currentPeriodStart: new Date(), currentPeriodEnd: new Date(Date.now() + 30 * 864e5) });

    const [second] = await db.insert(schema.branch).values({ garageId: garages.open!, code: "TWO", name: "Sanganer", addressLine2: `Sanganer${stamp}`, cityId: ids.cityId, pincode: "302029" }).returning();
    ids.second = second!.id;
    const service = { garageId: garages.open!, minutes: 180, price: 349900 };
    const [s, off, hid] = await db.insert(schema.garageService).values([
      { ...service, name: "Periodic Service" },
      { ...service, name: "Switched Off", isActive: false },
      { ...service, name: "Staff Only", isVisibleToCustomers: false },
    ]).returning();
    Object.assign(ids, { service: s!.id, offService: off!.id, hiddenService: hid!.id });
    await db.insert(schema.holiday).values({ garageId: garages.open!, day: ahead(20).slice(0, 10), name: "Stocktaking" });

    const { authFor } = await import("@bms-carvolf/core/server/auth/auth");
    const email = `customer-api-${stamp}@example.test`;
    staffUser = (await authFor("garage").api.signUpEmail({ body: { email, password, name: "Sunita Rao" }, headers: new Headers() })).user.id;
    const [role] = await db.insert(schema.role).values({ garageId: garages.open!, key: "garage_admin", name: "Garage Admin", permissions: { appointments: ["view", "create", "edit"] } }).returning();
    await db.insert(schema.staff).values({ garageId: garages.open!, userId: staffUser, roleId: role!.id, name: "Sunita Rao", phone: "+919800000001", employeeCode: `EMP-${stamp}`, status: "active" });
    staffToken = (await call("POST", "/api/v1/auth/sign-in", { body: { email, password }, ip: `10.${Number(stamp.slice(-6, -4))}.${Number(stamp.slice(-4, -2))}.${Number(stamp.slice(-2))}` })).json.data.token;
  }, 60_000);

  beforeEach(async () => {
    outside.resend = outside.googleKeys = null;
    // One test's traffic must not spend another's limits. Tests of the limits use one address or garage of their own.
    await db.delete(schema.rateLimit).where(like(schema.rateLimit.key, "app:customer-%"));
  });

  afterAll(async () => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    const all = Object.values(garages);
    await db.delete(schema.customerAccount).where(like(schema.customerAccount.email, `%-${stamp}-%`));
    if (all.length) {
      await db.delete(schema.appointment).where(inArray(schema.appointment.garageId, all));
      await db.delete(schema.staff).where(inArray(schema.staff.garageId, all));
      await db.delete(schema.garageSubscription).where(inArray(schema.garageSubscription.garageId, all));
      await db.delete(schema.vehicle).where(inArray(schema.vehicle.garageId, all));
      await db.delete(schema.customer).where(inArray(schema.customer.garageId, all));
      await db.delete(schema.branch).where(inArray(schema.branch.garageId, all));
      await db.delete(schema.garage).where(inArray(schema.garage.id, all));
    }
    await db.delete(schema.plan).where(eq(schema.plan.code, `cust${stamp}`));
    if (staffUser) {
      await db.delete(schema.securityEvent).where(eq(schema.securityEvent.userId, staffUser));
      await db.delete(schema.user).where(eq(schema.user.id, staffUser));
    }
    await db.delete(schema.city).where(eq(schema.city.name, `Jaipur${stamp}`));
    await db.delete(schema.state).where(eq(schema.state.code, `T${stamp}`));
    info.mockRestore();
    outbound.mockRestore();
    await pool.end();
  });

  // ---------- Two identities ----------

  describe("customers and staff stay apart", () => {
    const customerRoutes = table.filter((r) => r.pattern.startsWith("/api/customer/"));
    const signInSteps = [`${BASE}/auth/code`, `${BASE}/auth/verify`, `${BASE}/auth/google`];
    /** Served without a person: sign-in steps, health, and the crons' own secret. */
    const open = /^\/api\/(health|auth\/|v1\/auth\/sign-in$|console\/v1\/auth\/(sign-in|two-factor|fingerprint\/(challenge|sign-in)))/;
    const staffRoutes = table.filter((r) => !r.pattern.startsWith("/api/customer/") && !open.test(r.pattern));
    /** Real names where a path takes one: an unknown name is a 404 before anyone's sign-in is looked at. */
    const NAMES: Record<string, string> = { "[report]": "sales", "[kind]": "inventory" };
    const fill = (pattern: string) => pattern.replace(/\[\w+\]/g, (name) => NAMES[name] ?? DUMMY);

    it("a customer token opens no staff route", async () => {
      const p = await person();
      expect(staffRoutes.length).toBeGreaterThan(80);
      let checked = 0;
      for (const { file, pattern } of staffRoutes) {
        const mod = await load(file);
        for (const method of METHODS.filter((m) => mod[m])) {
          const body = method === "GET" ? undefined : {};
          // The console's files answer 404 on the garage's side, whoever asks. Its own side checks the person.
          const side = pattern.startsWith("/api/files/admin/") ? "/console" : "";
          const r = await call(method, `${side}${fill(pattern)}`, { token: p.token, body, headers: { cookie: `cvbms-garage.session_token=${p.token}; __Secure-cvbms-garage.session_token=${p.token}` } });
          // 303: the Google Drive callback, a page load, sends anyone without the right back with a refusal.
          if (r.status === 303) expect(r.headers.get("location"), pattern).toMatch(/[?&]drive=(not_set_up|expired|forbidden)$/);
          else expect([401, 403, 307], `${method} ${pattern} answered ${r.status}`).toContain(r.status);
          if (/\/v1\//.test(pattern)) expect(r.status, `${method} ${pattern}`).toBe(401);
          checked++;
        }
      }
      expect(checked).toBeGreaterThan(100);
      // Nor does the shared /api/auth endpoint know it.
      expect((await call("GET", "/api/auth/get-session", { token: p.token })).json).toBe("null");
    }, 60_000);

    it("a staff token, or none, or a cookie, opens no customer route", async () => {
      expect((await call("GET", "/api/v1/me", { token: staffToken })).status).toBe(200);
      const p = await person();
      for (const { file, pattern } of customerRoutes.filter((r) => !signInSteps.includes(r.pattern))) {
        const mod = await load(file);
        for (const method of METHODS.filter((m) => mod[m])) {
          const body = method === "GET" ? undefined : {};
          expect((await call(method, fill(pattern), { token: staffToken, body })).status, `${method} ${pattern} with a staff token`).toBe(401);
          expect((await call(method, fill(pattern), { body, headers: { cookie: `cv-customer.session_token=${p.token}` } })).status, `${method} ${pattern} with a cookie`).toBe(401);
        }
      }
    });

    it("refuses a token whose signature was changed, or that has none", async () => {
      const { token } = await person();
      expect((await call("GET", `${BASE}/me`, { token })).status).toBe(200);
      expect((await call("GET", `${BASE}/me`, { token: token.split(".")[0] })).status).toBe(401);
      expect((await call("GET", `${BASE}/me`, { token: `${token.split(".")[0]}.${"A".repeat(43)}` })).status).toBe(401);
    });

    it("isn't served to the console", async () => {
      expect((await call("POST", `/console${BASE}/auth/code`, { body: { email: newEmail() } })).status).toBe(404);
    });

    it("sets no cookie at sign-in", async () => {
      const email = newEmail();
      const r = await verify(email, (await askCode(email)).code);
      expect(r.status).toBe(200);
      expect(r.headers.get("set-cookie")).toBeNull();
      expect(r.headers.get("cache-control")).toContain("no-store");
    });
  });

  // ---------- The switch ----------

  it("answers 404 on every customer route while switched off, before looking at the token", async () => {
    const env = (await import("@bms-carvolf/core/env")).env as { CUSTOMER_API_ENABLED?: string };
    const p = await person();
    for (const value of ["false", undefined]) {
      env.CUSTOMER_API_ENABLED = value;
      try {
        for (const { file, pattern } of table.filter((r) => r.pattern.startsWith("/api/customer/"))) {
          const mod = await load(file);
          for (const method of METHODS.filter((m) => mod[m])) {
            const r = await call(method, pattern.replace(/\[\w+\]/g, DUMMY), { token: p.token, body: method === "GET" ? undefined : { email: p.email } });
            expect(r.status, `${method} ${pattern}`).toBe(404);
            expect(r.json).toEqual({ error: { code: "not_found", message: "Not found." } });
          }
        }
      } finally {
        env.CUSTOMER_API_ENABLED = "true";
      }
    }
  });

  // ---------- Codes ----------

  describe("one-time codes", () => {
    it("are never stored in clear text, nor is the address beside them", async () => {
      const email = newEmail();
      const { code, status } = await askCode(email);
      expect(status).toBe(200);
      expect(code).toMatch(/^\d{6}$/);
      const rows = await db.select().from(schema.customerVerification).where(like(schema.customerVerification.id, "code:%"));
      const limits = await db.select().from(schema.rateLimit).where(like(schema.rateLimit.key, "app:customer-code-%"));
      expect(rows.length).toBeGreaterThan(0);
      for (const row of rows) {
        // Hashes and the wrong-try count only. (Six digits could turn up inside a hash by chance, so check the shape.)
        expect(row.value).toMatch(/^[A-Za-z0-9_-]{43}\.\d$/);
        expect(row.identifier).toMatch(/^[A-Za-z0-9_-]{43}$/);
        expect(row.id).toBe(`code:${row.identifier}`);
      }
      expect(JSON.stringify([rows, limits])).not.toContain(email);
    });

    it("work once", async () => {
      const email = newEmail();
      const { code } = await askCode(email);
      expect((await verify(email, code)).status).toBe(200);
      const again = await verify(email, code);
      expect(again.status).toBe(422);
      expect(again.json.error.code).toBe("invalid_code");
    });

    it("work once when eight requests arrive together", async () => {
      const email = newEmail();
      const { code } = await askCode(email);
      const all = await Promise.all(Array.from({ length: 8 }, () => verify(email, code)));
      expect(all.map((r) => r.status).sort()).toEqual([200, ...Array<number>(7).fill(422)]);
      const accounts = await db.select({ id: schema.customerAccount.id }).from(schema.customerAccount).where(eq(schema.customerAccount.email, email));
      expect(accounts).toHaveLength(1);
      expect(await db.select().from(schema.customerSession).where(eq(schema.customerSession.userId, accounts[0]!.id))).toHaveLength(1);
    });

    it("stop after five wrong tries, one after another", async () => {
      const email = newEmail();
      const { code } = await askCode(email);
      for (let i = 0; i < 5; i++) expect((await verify(email, wrong(code))).status).toBe(422);
      expect((await verify(email, code)).status).toBe(422);
    });

    it("count every wrong try made at the same moment", async () => {
      // Straight to codes.ts: through the route, the hourly limit on checks would stop some of these first.
      const { checkCode, issueCode } = await import("@bms-carvolf/core/server/customer/codes");
      const email = newEmail();
      const code = await issueCode(email);
      expect(await Promise.all(Array.from({ length: 5 }, () => checkCode(email, wrong(code))))).toEqual(Array(5).fill(false));
      expect(await checkCode(email, code)).toBe(false);
      const fresh = await issueCode(email);
      expect(await Promise.all(Array.from({ length: 4 }, () => checkCode(email, wrong(fresh))))).toEqual(Array(4).fill(false));
      expect(await checkCode(email, fresh)).toBe(true);
    });

    it("limit checks across codes, so asking for a new one doesn't buy endless guesses", async () => {
      const email = newEmail();
      let refused = 0;
      let code = "";
      for (let i = 0; i < 12; i++) {
        if (i % 5 === 0) code = (await askCode(email)).code;
        if ((await verify(email, wrong(code))).status === 429) refused++;
      }
      expect(refused).toBe(2);
      const right = await verify(email, code);
      expect(right.status).toBe(429);
      expect(Number(right.headers.get("retry-after"))).toBeGreaterThan(0);
    });

    it("expire, and a new one replaces the last", async () => {
      const email = newEmail();
      const first = (await askCode(email)).code;
      const second = (await askCode(email)).code;
      if (first !== second) expect((await verify(email, first)).status).toBe(422);
      await db.update(schema.customerVerification).set({ expiresAt: new Date(Date.now() - 1000) });
      expect((await verify(email, second)).status).toBe(422);
    });

    it("are limited per address in ten minutes and a day, also in parallel", async () => {
      const email = newEmail();
      const burst = await Promise.all(Array.from({ length: 6 }, () => askCode(email)));
      expect(burst.filter((r) => r.status === 200)).toHaveLength(3);
      expect(burst.filter((r) => r.status === 429)).toHaveLength(3);
      const other = newEmail();
      let sent = 0;
      for (let i = 0; i < 12; i++) {
        await db.delete(schema.rateLimit).where(like(schema.rateLimit.key, "app:customer-code-send:email:%"));
        if ((await askCode(other)).status === 200) sent++;
      }
      expect(sent).toBe(8);
    });

    it("are limited per IP address across emails, without spending the emails' own limits", async () => {
      const ip = "198.51.100.251";
      const all = await Promise.all(Array.from({ length: 23 }, () => askCode(newEmail(), ip)));
      expect(all.filter((r) => r.status === 429)).toHaveLength(3);
      const counted = await db.select().from(schema.rateLimit).where(like(schema.rateLimit.key, "app:customer-code-send-day:email:%"));
      expect(counted).toHaveLength(20);
    });

    describe("a visitor's address from the website", () => {
      const env = async () => (await import("@bms-carvolf/core/env")).env as { CUSTOMER_WEB_KEY?: string };
      const web = "198.51.100.252"; // the website's own server
      const ask = (visitor: string, key?: string) => call("POST", `${BASE}/auth/code`, { body: { email: newEmail() }, ip: web, headers: { "x-carvolf-client-ip": visitor, ...(key === undefined ? {} : { "x-carvolf-web-key": key }) } });
      /** Each sender counts twice: for the quarter hour and for the day. */
      const counted = async () => (await db.select({ key: schema.rateLimit.key }).from(schema.rateLimit).where(like(schema.rateLimit.key, "app:customer-code-%:ip:%"))).map((r) => r.key.split(":ip:")[1]).sort();

      it("counts instead of the website's, with the right key", async () => {
        for (const v of ["192.0.2.1", "192.0.2.1", "2001:db8::7"]) expect((await ask(v, VARS.CUSTOMER_WEB_KEY)).status).toBe(200);
        const email = newEmail();
        await call("POST", `${BASE}/auth/verify`, { body: { email, code: "000000" }, ip: web, headers: { "x-carvolf-client-ip": "192.0.2.9", "x-carvolf-web-key": VARS.CUSTOMER_WEB_KEY } });
        expect(await counted()).toEqual(["192.0.2.1", "192.0.2.1", "192.0.2.9", "2001:db8::7", "2001:db8::7"]);
        // One visitor's limit is theirs alone.
        const many = await Promise.all(Array.from({ length: 21 }, () => ask("192.0.2.1", VARS.CUSTOMER_WEB_KEY)));
        expect(many.filter((r) => r.status === 429)).toHaveLength(3);
        expect((await ask("192.0.2.2", VARS.CUSTOMER_WEB_KEY)).status).toBe(200);
      });

      it("is ignored with a wrong key or none, so inventing addresses buys no more codes", async () => {
        const wrong = [undefined, "", "x", VARS.CUSTOMER_WEB_KEY.slice(0, -1), `${VARS.CUSTOMER_WEB_KEY}0`, VARS.CUSTOMER_WEB_KEY.toUpperCase()];
        const all: number[] = [];
        for (let i = 0; i < 24; i++) all.push((await ask(`192.0.2.${i + 1}`, wrong[i % wrong.length])).status);
        expect(all).toEqual([...Array<number>(20).fill(200), ...Array<number>(4).fill(429)]);
        expect(await counted()).toEqual([web, web]);
      });

      it("is ignored while the key is unset or too short to trust", async () => {
        const e = await env();
        try {
          for (const key of [undefined, "short"]) {
            e.CUSTOMER_WEB_KEY = key;
            expect((await ask("192.0.2.1", key ?? "")).status).toBe(200);
            expect((await ask("192.0.2.1", VARS.CUSTOMER_WEB_KEY)).status).toBe(200);
          }
        } finally {
          e.CUSTOMER_WEB_KEY = VARS.CUSTOMER_WEB_KEY;
        }
        expect(await counted()).toEqual([web, web]);
      });

      it("is ignored when it isn't an address, and isn't kept with the session", async () => {
        for (const v of ["", "somewhere", "192.0.2.1, 192.0.2.2"]) expect((await ask(v, VARS.CUSTOMER_WEB_KEY)).status).toBe(200);
        expect(await counted()).toEqual([web, web]);
        const email = newEmail();
        const { code } = await askCode(email);
        await call("POST", `${BASE}/auth/verify`, { body: { email, code }, ip: web, headers: { "x-carvolf-client-ip": "192.0.2.77", "x-carvolf-web-key": VARS.CUSTOMER_WEB_KEY } });
        expect(await db.select().from(schema.customerSession).where(eq(schema.customerSession.ipAddress, "192.0.2.77"))).toEqual([]);
      });

      it("and its key never reach the error tracker", async () => {
        const { scrubEvent } = await import("@bms-carvolf/core/server/observability/scrub");
        expect(scrubEvent({ request: { headers: { "x-carvolf-web-key": "k", "X-CarVolf-Client-Ip": "192.0.2.1", accept: "*/*" } } } as never)).toEqual({ request: { headers: { accept: "*/*" } } });
      });
    });

    it("find one account and one limit however the address is typed, and refuse what isn't one", async () => {
      const email = newEmail();
      const { code } = await askCode(email);
      expect((await verify(`  ${email.toUpperCase()} `, code)).json.data.customer.email).toBe(email);
      for (const bad of ["", "asha", "asha@", "asha@example", "a b@example.com", `${"a".repeat(250)}@example.com`, "ashÄ@example.com", 98, null]) expect((await call("POST", `${BASE}/auth/code`, { body: { email: bad } })).status, String(bad)).toBe(422);
      expect((await call("POST", `${BASE}/auth/code`, { body: { mobile: "9829012345" } })).status).toBe(422);
    });

    it("are asked for with the same answer whether or not the address is known", async () => {
      const known = await person();
      const [a, b] = [await askCode(known.email), await askCode(newEmail())];
      expect([a.status, a.json]).toEqual([b.status, b.json]);
      expect([a.code, b.code]).toEqual([expect.stringMatching(/^\d{6}$/), expect.stringMatching(/^\d{6}$/)]);
    });

    it("arrive in an email that keeps the code out of the subject", async () => {
      const email = newEmail();
      const { code } = await askCode(email);
      const mail = outside.mail.at(-1)!;
      expect(mail).toMatchObject({ to: email, subject: "Your CarVolf sign-in code" });
      expect(mail.text).toContain("for 5 minutes");
      expect(mail.text).toContain(code);
    });

    it("stop at 80 a day for everyone together, and warn once at 60", async () => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
      const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
      const total = (count: number) => db.insert(schema.rateLimit).values({ id: `total${stamp}`, key: "app:customer-code-send-day:total", count, lastRequest: Date.now() + 3_600_000 }).onConflictDoUpdate({ target: schema.rateLimit.key, set: { count } });
      try {
        await total(58);
        for (let i = 0; i < 3; i++) expect((await askCode(newEmail())).status).toBe(200);
        expect(warn.mock.calls.filter((c) => String(c[0]).includes("customer_codes.near_daily_total"))).toHaveLength(1);
        await total(79);
        expect((await askCode(newEmail())).status).toBe(200);
        const r = await askCode(newEmail());
        expect([r.status, r.json.error.code, r.code]).toEqual([429, "rate_limited", ""]);
        expect(Number(r.headers.get("retry-after"))).toBeGreaterThan(0);
      } finally {
        warn.mockRestore();
        error.mockRestore();
      }
    });

    it("stop at 40 a day for one IP address, so it can't use up everyone's", async () => {
      const ip = "198.51.100.253";
      await db.insert(schema.rateLimit).values({ id: `ipday${stamp}`, key: `app:customer-code-send-day:ip:${ip}`, count: 39, lastRequest: Date.now() + 3_600_000 });
      expect([(await askCode(newEmail(), ip)).status, (await askCode(newEmail(), ip)).status]).toEqual([200, 429]);
    });

    describe("that can't be sent", () => {
      /** Everything logged while `work` runs. */
      async function logged(work: () => Promise<void>): Promise<string> {
        const output = (["warn", "error", "log"] as const).map((k) => vi.spyOn(console, k).mockImplementation(() => undefined));
        info.mockClear();
        try {
          await work();
          return JSON.stringify([...info.mock.calls, ...output.flatMap((o) => o.mock.calls)]);
        } finally {
          output.forEach((o) => o.mockRestore());
        }
      }
      const noCode = async (email: string) => {
        const { emailHash } = await import("@bms-carvolf/core/server/customer/codes");
        expect(await db.select().from(schema.customerVerification).where(eq(schema.customerVerification.identifier, emailHash(email)))).toEqual([]);
      };
      const UNAVAILABLE = { code: "email_unavailable", message: "We can't send codes right now. Try again later." };

      it("because production has no email service: an error, with no code made and nothing counted", async () => {
        const email = newEmail();
        const text = await logged(async () => {
          vi.stubEnv("NODE_ENV", "production");
          vi.stubEnv("RESEND_API_KEY", "");
          try {
            const r = await call("POST", `${BASE}/auth/code`, { body: { email } });
            expect([r.status, r.json.error]).toEqual([503, UNAVAILABLE]);
          } finally {
            vi.unstubAllEnvs();
          }
        });
        await noCode(email);
        expect(await db.select().from(schema.rateLimit).where(like(schema.rateLimit.key, "app:customer-code-%"))).toEqual([]);
        expect(text).toContain("customer_codes.email_not_set_up");
        expect(text).not.toContain(email);
      });

      it.each([
        ["the service refuses it", (email: string) => Response.json({ name: "daily_quota_exceeded", message: `Can't send to ${email}` }, { status: 429 }), "daily_quota_exceeded"],
        ["the service can't be reached", (email: string): Response => { throw new TypeError(`fetch failed for ${email}`); }, "TypeError"],
      ])("because %s: an error, the code is dropped, and the log says why without the address", async (_why, answer, reason) => {
        const email = newEmail();
        outside.resend = () => answer(email);
        const text = await logged(async () => {
          const r = await call("POST", `${BASE}/auth/code`, { body: { email } });
          expect([r.status, r.json.error]).toEqual([503, UNAVAILABLE]);
        });
        await noCode(email);
        expect(text).toContain(reason);
        expect(text).not.toContain(email);
      });
    });

    it("keep addresses, numbers and names out of the error log when the database fails", async () => {
      const { customerErrorResponse } = await import("@bms-carvolf/core/server/api/customer-handler");
      const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
      const failure = await db.execute(sql`select ${"+919829012345"}::int, ${"Ramesh Sharma"}, ${"ramesh@example.com"}`).catch((e: unknown) => e);
      expect(String(failure)).toContain("Ramesh");
      expect(customerErrorResponse(failure).status).toBe(500);
      const logged = JSON.stringify(errors.mock.calls);
      errors.mockRestore();
      expect(logged).toContain("api.error");
      expect(logged).toContain("22003"); // the Postgres code stays, to find the fault by
      expect(logged).not.toMatch(/9829012345|ramesh/i);
    });
  });

  // ---------- Account ----------

  describe("account", () => {
    it("asks for the name, the mobile number and the consent, and stores them together", async () => {
      const email = newEmail();
      const mobile = newMobile();
      const r = await verify(email, (await askCode(email)).code);
      expect(r.json.data).toEqual({ token: expect.any(String), expiresAt: expect.any(String), state: "needs_details", customer: { email, mobile: null, name: "" } });
      const token = r.json.data.token as string;
      const early = await call("GET", `${BASE}/vehicles`, { token });
      expect([early.status, early.json.error.code]).toEqual([403, "details_required"]);
      const save = (body: unknown) => call("PATCH", `${BASE}/me`, { token, body });
      const consentVersion = "draft-2026-12-31-2";
      const name = "Ramesh Sharma";
      for (const bad of ["", "R", "Ramesh 2", "x".repeat(61), null]) expect((await save({ name: bad, mobile, consentVersion })).status).toBe(422);
      for (const bad of ["", "12345", "5829012345", "+14155550100", null, 98, undefined]) expect((await save({ name, mobile: bad, consentVersion })).status, String(bad)).toBe(422);

      // Finishing registration needs the consent; nothing is saved without it.
      for (const without of [{}, { consentVersion: null }]) {
        const refused = await save({ name, mobile, ...without });
        expect([refused.status, refused.json.error.message]).toEqual([422, "Agree to the terms to finish registering."]);
      }
      for (const bad of ["", "x".repeat(41), "two words", 2026]) expect((await save({ name, mobile, consentVersion: bad })).status).toBe(422);
      expect((await call("GET", `${BASE}/me`, { token })).json.data).toEqual({ state: "needs_details", customer: { email, mobile: null, name: "" } });
      const signedIn = { state: "signed_in", customer: { email, mobile, name } };
      expect((await save({ name: " Ramesh Sharma ", mobile: `+91 ${mobile.slice(0, 5)} ${mobile.slice(5)}`, consentVersion })).json.data).toEqual(signedIn);
      expect((await call("GET", `${BASE}/me`, { token })).json.data).toEqual(signedIn);
      const stored = async () => (await accountsOf(email))[0]!;
      const agreed = await stored();
      expect(agreed).toMatchObject({ consentVersion, emailVerified: true, phoneNumber: `+91${mobile}` });
      expect(Math.abs(agreed.consentAt!.getTime() - Date.now())).toBeLessThan(10_000);

      // Later changes don't, and leave what they agreed to alone; a newer version replaces it.
      const other = newMobile();
      expect((await save({ name: "Ramesh K Sharma", mobile: other })).json.data.customer).toEqual({ email, mobile: other, name: "Ramesh K Sharma" });
      expect(await stored()).toMatchObject({ name: "Ramesh K Sharma", phoneNumber: `+91${other}`, consentVersion, consentAt: agreed.consentAt });
      expect((await save({ name: "Ramesh K Sharma", mobile: other, consentVersion: "2027-02-01" })).status).toBe(200);
      expect((await stored()).consentVersion).toBe("2027-02-01");
    });

    it.each([["name", { name: "" }], ["mobile number", { phoneNumber: null }], ["consent", { consentAt: null, consentVersion: null }]])("needs details, and says what is known, while the %s is missing", async (_what, missing) => {
      const p = await person();
      await db.update(schema.customerAccount).set(missing).where(eq(schema.customerAccount.id, p.id));
      const customer = { email: p.email, mobile: "phoneNumber" in missing ? null : p.mobile, name: "name" in missing ? "" : "Ramesh Sharma" };
      expect((await call("GET", `${BASE}/me`, { token: p.token })).json.data).toEqual({ state: "needs_details", customer });
      expect((await verify(p.email, (await askCode(p.email)).code)).json.data).toMatchObject({ state: "needs_details", customer });
      expect((await request(p)).status).toBe(403);
    });

    it("two customers with one mobile number see nothing of each other's", async () => {
      const mobile = newMobile();
      const [a, b] = [await person("Asha Patel", newEmail(), mobile), await person("Vikram Singh", newEmail(), mobile)];
      expect(a.id).not.toBe(b.id);
      const mine = (await request(a)).json.data.id as string;
      const seen = async (p: Person) => (await Promise.all(["me", "vehicles", "appointments", "garages/recent"].map((r) => call("GET", `${BASE}/${r}`, { token: p.token })))).map((r) => r.json.data);
      const [me, cars, visits, recent] = await seen(b);
      expect(me.customer).toEqual({ email: b.email, mobile, name: "Vikram Singh" });
      expect(cars.map((v: { id: string }) => v.id)).toEqual([b.vehicleId]);
      expect([visits, recent]).toEqual([[], null]);
      expect((await call("GET", `${BASE}/appointments/${mine}`, { token: b.token })).status).toBe(404);
      // Each comes back to their own account, not to the other's by the number.
      expect((await verify(b.email, (await askCode(b.email)).code)).json.data.customer).toEqual({ email: b.email, mobile, name: "Vikram Singh" });
      expect((await call("DELETE", `${BASE}/me`, { token: b.token })).status).toBe(200);
      expect((await seen(a))[2]).toHaveLength(1);
    });

    it("a known customer is signed in at once, with their cars, garage and appointments", async () => {
      const p = await person();
      const visit = (await request(p)).json.data.id;
      const again = (await verify(p.email, (await askCode(p.email)).code)).json.data;
      expect(again).toMatchObject({ state: "signed_in", customer: { email: p.email, mobile: p.mobile, name: "Ramesh Sharma" } });
      const get = async (r: string) => (await call("GET", `${BASE}/${r}`, { token: again.token })).json.data;
      expect((await get("vehicles"))[0].id).toBe(p.vehicleId);
      expect((await get("appointments"))[0].id).toBe(visit);
      expect((await get("garages/recent")).id).toBe(garages.open);
    });

    it("comes back to the same account with a new code, and signing out ends only that token", async () => {
      const p = await person();
      const again = await verify(p.email, (await askCode(p.email)).code);
      expect(again.json.data).toMatchObject({ state: "signed_in", customer: { name: "Ramesh Sharma" } });
      expect((await call("POST", `${BASE}/auth/sign-out`, { token: p.token })).status).toBe(200);
      expect((await call("GET", `${BASE}/me`, { token: p.token })).status).toBe(401);
      expect((await call("GET", `${BASE}/me`, { token: again.json.data.token })).status).toBe(200);
    });

    it("deletes sign-in data, cars and links, cancels open appointments and leaves the garage its records", async () => {
      const p = await person("Kavita Joshi");
      const waiting = (await request(p)).json.data.id as string;
      const agreed = (await request(p, { preferredTime: ahead(3) })).json.data.id as string;
      await asStaff((tx, ctx, s) => s.confirmAppointment(tx, ctx, agreed, slot(ahead(3))));
      const second = (await verify(p.email, (await askCode(p.email)).code)).json.data.token as string;
      expect((await call("DELETE", `${BASE}/me`, { token: p.token })).status).toBe(200);

      for (const token of [p.token, second]) expect((await call("GET", `${BASE}/me`, { token })).status).toBe(401);
      expect(await db.select().from(schema.customerAccount).where(eq(schema.customerAccount.id, p.id))).toEqual([]);
      expect(await db.select().from(schema.customerSession).where(eq(schema.customerSession.userId, p.id))).toEqual([]);
      expect(await db.select().from(schema.customerAccountVehicle).where(eq(schema.customerAccountVehicle.customerAccountId, p.id))).toEqual([]);
      expect(await db.select().from(schema.customerLink).where(eq(schema.customerLink.customerAccountId, p.id))).toEqual([]);
      expect(await db.select().from(schema.apiIdempotency).where(eq(schema.apiIdempotency.principalId, p.id))).toEqual([]);
      const kept = await db.select().from(schema.appointment).where(inArray(schema.appointment.id, [waiting, agreed]));
      expect(kept.map((a) => [a.status, a.closedBy, a.customerLinkId])).toEqual([["cancelled", "customer", null], ["cancelled", "customer", null]]);
      // The same address starts again with nothing.
      const fresh = (await verify(p.email, (await askCode(p.email)).code)).json.data;
      expect(fresh).toMatchObject({ state: "needs_details", customer: { mobile: null, name: "" } });
    });
  });

  // ---------- Google ----------

  describe("Google sign-in", () => {
    type Keys = Awaited<ReturnType<typeof generateKeyPair>>;
    let keys: Keys;
    let subs = 0;
    const newSub = () => `10${stamp}${String(subs++).padStart(12, "0")}`;
    const now = () => Math.floor(Date.now() / 1000);

    beforeAll(async () => {
      keys = await generateKeyPair("RS256", { extractable: true });
      outside.jwk = { ...(await exportJWK(keys.publicKey)), kid: "test-key", alg: "RS256", use: "sig" };
    });

    /** What Google sends the app, with anything changed or left out (undefined). */
    const token = (over: JWTPayload = {}, key = keys.privateKey, header: object = {}) =>
      new SignJWT({ iss: "https://accounts.google.com", aud: VARS.CUSTOMER_GOOGLE_CLIENT_ID, azp: "android-client", sub: newSub(), email: newEmail(), email_verified: true, name: "Asha Verma", iat: now(), exp: now() + 3600, jti: crypto.randomUUID(), ...over })
        .setProtectedHeader({ alg: "RS256", kid: "test-key", typ: "JWT", ...header })
        .sign(key);
    const google = (idToken: unknown, ip = newIp()) => call("POST", `${BASE}/auth/google`, { body: { idToken }, ip });
    const linksOf = (accountId: string) => db.select().from(schema.customerAuthAccount).where(eq(schema.customerAuthAccount.userId, accountId));
    const quiet = async (work: () => Promise<void>) => {
      const output = (["warn", "error"] as const).map((k) => vi.spyOn(console, k).mockImplementation(() => undefined));
      try {
        await work();
        return output.flatMap((o) => o.mock.calls.map((c) => String(c[0]))).join("\n");
      } finally {
        output.forEach((o) => o.mockRestore());
      }
    };

    it("makes an account with what Google knows, and still asks for the rest", async () => {
      const email = newEmail();
      const sub = newSub();
      const r = await google(await token({ sub, email: email.toUpperCase() }));
      expect([r.status, r.json.data]).toEqual([200, { token: expect.any(String), expiresAt: expect.any(String), state: "needs_details", customer: { email, mobile: null, name: "Asha Verma" } }]);
      expect(r.headers.get("set-cookie")).toBeNull();
      const [account] = await accountsOf(email);
      expect(await linksOf(account!.id)).toMatchObject([{ providerId: "google", accountId: sub, idToken: null, accessToken: null }]);
      // A name from Google isn't consent.
      const save = (body: object) => call("PATCH", `${BASE}/me`, { token: r.json.data.token, body: { name: "Asha Verma", mobile: newMobile(), ...body } });
      expect((await save({})).status).toBe(422);
      expect((await save({ consentVersion: "2026-12-31" })).json.data.state).toBe("signed_in");
      expect((await google(await token({ sub, email, name: "Someone Else" }))).json.data).toMatchObject({ state: "signed_in", customer: { name: "Asha Verma" } });
    });

    it("leaves the name empty when Google's isn't one a customer could give", async () => {
      for (const name of [undefined, "Asha 2", "", "x".repeat(80)]) expect((await google(await token({ name }))).json.data.customer.name).toBe("");
    });

    it("refuses a token that is expired, not yet valid, for another audience or issuer, unverified, incomplete, forged or not a token", async () => {
      const other = await generateKeyPair("RS256");
      const email = newEmail();
      const [head, body, signature] = (await token({ email })).split(".") as [string, string, string];
      const changed = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(body, "base64url").toString()), email: "victim@example.test" })).toString("base64url");
      const unsigned = Buffer.from(JSON.stringify({ alg: "none", kid: "test-key" })).toString("base64url");
      const bad: Record<string, string> = {
        expired: await token({ email, iat: now() - 7200, exp: now() - 60 }),
        "no expiry": await token({ email, exp: undefined }),
        "not yet valid": await token({ email, nbf: now() + 600 }),
        "another audience": await token({ email, aud: "android-client" }),
        "no audience": await token({ email, aud: undefined }),
        "another issuer": await token({ email, iss: "https://accounts.example.com" }),
        "unverified email": await token({ email, email_verified: false }),
        "verified as text": await token({ email, email_verified: "true" }),
        "no word on the email": await token({ email, email_verified: undefined }),
        "no email": await token({ email: undefined }),
        "no sub": await token({ email, sub: undefined }),
        "signed by someone else": await token({ email }, other.privateKey),
        "an unknown key": await token({ email }, other.privateKey, { kid: "other-key" }),
        "changed after signing": `${head}.${changed}.${signature}`,
        "an HMAC made with the public key": await new SignJWT({ iss: "https://accounts.google.com", aud: VARS.CUSTOMER_GOOGLE_CLIENT_ID, sub: "1", email, email_verified: true, exp: now() + 3600 }).setProtectedHeader({ alg: "HS256", kid: "test-key" }).sign(new TextEncoder().encode(JSON.stringify(outside.jwk))),
        "no signature": `${unsigned}.${body}.`,
        "not a token": "hello",
      };
      const logged = await quiet(async () => {
        for (const [why, t] of Object.entries(bad)) {
          const r = await google(t);
          expect([r.status, r.json.error], why).toEqual([422, { code: "invalid_google_token", message: "Google sign-in did not work. Try again, or use your email." }]);
        }
        for (const t of ["", null, undefined, 5, "x".repeat(8193)]) expect((await google(t)).status).toBe(422);
      });
      expect(await accountsOf(email)).toEqual([]);
      expect(await accountsOf("victim@example.test")).toEqual([]);
      expect(logged).toContain("ERR_JWT_CLAIM_VALIDATION_FAILED:aud");
      expect(logged).not.toMatch(new RegExp(`${email}|Asha|${body.slice(0, 40)}`));
    });

    it("accepts a token once, also when it is sent eight times together or its signature is written another way", async () => {
      const email = newEmail();
      const t = await token({ email });
      // The last character of the signature has spare bits that decoders ignore.
      const last = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
      const rewrite = (text: string) => `${text.slice(0, -1)}${last[last.indexOf(text.at(-1)!) ^ 1]}`;
      const twin = rewrite(t);
      expect((await google(rewrite(await token()))).status, "a rewritten one is a valid token").toBe(200);
      expect(Buffer.from(twin.split(".")[2]!, "base64url")).toEqual(Buffer.from(t.split(".")[2]!, "base64url"));
      await quiet(async () => {
        const all = await Promise.all(Array.from({ length: 8 }, (_, i) => google(i % 2 ? t : twin)));
        expect(all.map((r) => r.status).sort()).toEqual([200, ...Array<number>(7).fill(422)]);
        for (const again of [t, twin]) expect((await google(again)).status).toBe(422);
      });
      const [account, ...more] = await accountsOf(email);
      expect(more).toEqual([]);
      expect(await db.select().from(schema.customerSession).where(eq(schema.customerSession.userId, account!.id))).toHaveLength(1);
      const kept = JSON.stringify(await db.select().from(schema.customerVerification));
      expect(kept).toContain("google-token:");
      expect(kept).not.toContain(t.split(".")[1]);
    });

    it("remembers a used token until it has expired, whatever else is cleared", async () => {
      const t = await token();
      expect((await google(t)).status).toBe(200);
      await askCode(newEmail()); // clears expired rows
      await quiet(async () => expect((await google(t)).status).toBe(422));
    });

    it("a sign-in that fails after the check leaves the token usable", async () => {
      const { useGoogleToken } = await import("@bms-carvolf/core/server/customer/google");
      const t = await token();
      const failed = db.transaction(async (tx) => {
        expect(await useGoogleToken(tx as never, t, new Date(Date.now() + 3_600_000))).toBe(true);
        throw new Error("connection lost");
      });
      await expect(failed).rejects.toThrow("connection lost");
      expect((await google(t)).status).toBe(200);
    });

    it("reaches the same account as an emailed code, from either side", async () => {
      const p = await person();
      const byGoogle = await google(await token({ email: p.email, name: "Google Name" }));
      expect(byGoogle.json.data).toMatchObject({ state: "signed_in", customer: { email: p.email, mobile: p.mobile, name: "Ramesh Sharma" } });
      expect((await call("GET", `${BASE}/vehicles`, { token: byGoogle.json.data.token })).json.data[0].id).toBe(p.vehicleId);

      const email = newEmail();
      await google(await token({ email }));
      expect((await verify(email, (await askCode(email)).code)).json.data.customer).toEqual({ email, mobile: null, name: "Asha Verma" });
      expect(await accountsOf(email)).toHaveLength(1);
    });

    it("makes one account when a code and several Google tokens arrive together", async () => {
      const email = newEmail();
      const sub = newSub();
      const { code } = await askCode(email);
      const tokens = await Promise.all(Array.from({ length: 5 }, () => token({ email, sub })));
      const all = await Promise.all([verify(email, code), ...tokens.map((t) => google(t))]);
      expect(all.map((r) => r.status)).toEqual(Array(6).fill(200));
      const accounts = await accountsOf(email);
      expect(accounts).toHaveLength(1);
      expect(await linksOf(accounts[0]!.id)).toHaveLength(1);
      expect(await db.select().from(schema.customerSession).where(eq(schema.customerSession.userId, accounts[0]!.id))).toHaveLength(6);
    });

    it("finds a returning customer by Google's id after their address changed, and follows the change", async () => {
      const p = await person();
      const sub = newSub();
      await google(await token({ sub, email: p.email }));
      const moved = newEmail();
      expect((await google(await token({ sub, email: moved }))).json.data).toMatchObject({ state: "signed_in", customer: { email: moved, mobile: p.mobile } });
      expect((await accountsOf(moved))[0]!.id).toBe(p.id);
      // Whoever has the old address now starts with nothing.
      expect((await verify(p.email, (await askCode(p.email)).code)).json.data.state).toBe("needs_details");
    });

    it("merges nothing when the new address already has an account", async () => {
      const [a, b] = [await person("Asha Patel"), await person("Vikram Singh")];
      const sub = newSub();
      await google(await token({ sub, email: a.email }));
      expect((await google(await token({ sub, email: b.email }))).json.data.customer).toMatchObject({ email: a.email, name: "Asha Patel" });
      expect((await accountsOf(b.email))[0]).toMatchObject({ id: b.id, name: "Vikram Singh" });
      expect(await linksOf(b.id)).toEqual([]);
    });

    it("an address that passed to another Google customer no longer lets the first one in", async () => {
      const email = newEmail();
      const [first, second] = [newSub(), newSub()];
      await google(await token({ sub: first, email }));
      await google(await token({ sub: second, email }));
      const [account] = await accountsOf(email);
      expect((await linksOf(account!.id)).map((l) => l.accountId)).toEqual([second]);
      const elsewhere = newEmail();
      await google(await token({ sub: first, email: elsewhere }));
      expect((await accountsOf(elsewhere))[0]!.id).not.toBe(account!.id);
    });

    it("goes with the account when it is deleted", async () => {
      const sub = newSub();
      const email = newEmail();
      const r = await google(await token({ sub, email }));
      expect((await call("DELETE", `${BASE}/me`, { token: r.json.data.token })).status).toBe(200);
      expect(await db.select().from(schema.customerAuthAccount).where(eq(schema.customerAuthAccount.accountId, sub))).toEqual([]);
    });

    it("without the client ID only Google sign-in fails, clearly, and no token is accepted", async () => {
      const env = (await import("@bms-carvolf/core/env")).env as { CUSTOMER_GOOGLE_CLIENT_ID?: string };
      const email = newEmail();
      env.CUSTOMER_GOOGLE_CLIENT_ID = undefined;
      try {
        const logged = await quiet(async () => {
          for (const over of [{}, { aud: undefined }, { aud: "undefined" }]) {
            const r = await google(await token({ email, ...over }));
            expect([r.status, r.json.error]).toEqual([503, { code: "google_unavailable", message: "Google sign-in isn't available right now. Use your email instead." }]);
          }
        });
        expect(logged).toContain("CUSTOMER_GOOGLE_CLIENT_ID");
        expect((await verify(email, (await askCode(email)).code)).status).toBe(200);
      } finally {
        env.CUSTOMER_GOOGLE_CLIENT_ID = VARS.CUSTOMER_GOOGLE_CLIENT_ID;
      }
    });

    it("says Google is unavailable, not that the token is wrong, when its keys can't be read", async () => {
      vi.resetModules(); // jose keeps the keys it has already read
      const { checkGoogleToken } = await import("@bms-carvolf/core/server/customer/google");
      const t = await token();
      for (const answer of [() => new Response("down", { status: 500 }), (): Response => { throw new TypeError("fetch failed"); }, () => new Response("not json")]) {
        outside.googleKeys = answer;
        expect(await checkGoogleToken(t, VARS.CUSTOMER_GOOGLE_CLIENT_ID)).toMatchObject({ ok: false, unreachable: true });
      }
      outside.googleKeys = null;
      expect(await checkGoogleToken(t, VARS.CUSTOMER_GOOGLE_CLIENT_ID)).toMatchObject({ ok: true });
      vi.resetModules();
    });

    it("is limited per IP address", async () => {
      await quiet(async () => {
        const all = await Promise.all(Array.from({ length: 42 }, () => google("hello", "198.51.100.254")));
        expect(all.filter((r) => r.status === 429)).toHaveLength(2);
      });
    });
  });

  // ---------- Vehicles ----------

  describe("vehicles", () => {
    it("adds, lists newest first, refuses the same number written another way, and removes", async () => {
      const p = await person();
      const car = { registration: "rj14-cb-7781", make: "Hyundai", model: "Creta SX", fuel: "Diesel" };
      const same = await call("POST", `${BASE}/vehicles`, { token: p.token, body: car });
      expect([same.status, same.json.error.message]).toEqual([409, "You have already added this vehicle."]);
      const added = await call("POST", `${BASE}/vehicles`, { token: p.token, body: { ...car, registration: "26 BH 9666 VV" } });
      expect(added.status).toBe(201);
      expect(added.json.data).toMatchObject({ registration: "26BH9666VV", make: "Hyundai", model: "Creta SX", fuel: "Diesel" });
      const list = await call("GET", `${BASE}/vehicles`, { token: p.token });
      expect(list.json.data.map((v: { registration: string }) => v.registration)).toEqual(["26BH9666VV", "RJ14CB7781"]);
      for (const bad of [{ registration: "RJ" }, { make: "" }, { fuel: "Steam" }]) expect((await call("POST", `${BASE}/vehicles`, { token: p.token, body: { ...car, ...bad } })).status).toBe(422);
      expect((await call("DELETE", `${BASE}/vehicles/${added.json.data.id}`, { token: p.token })).status).toBe(200);
      expect((await call("DELETE", `${BASE}/vehicles/${added.json.data.id}`, { token: p.token })).status).toBe(404);
    });

    it("keeps one current: the last chosen or added, and never by someone else", async () => {
      const [p, other] = [await person(), await person()];
      const add = async (registration: string) => (await call("POST", `${BASE}/vehicles`, { token: p.token, body: { registration, make: "Tata", model: "Nexon", fuel: "Electric" } })).json.data.id as string;
      const [second, third] = [await add("RJ14 AB 1234"), await add("RJ14 AB 5678")];
      const order = async () => (await call("GET", `${BASE}/vehicles`, { token: p.token })).json.data.map((v: { id: string }) => v.id);
      expect(await order()).toEqual([third, second, p.vehicleId]);
      const chosen = await call("POST", `${BASE}/vehicles/${p.vehicleId}/current`, { token: p.token });
      expect(chosen.status).toBe(200);
      expect(chosen.json.data.map((v: { id: string }) => v.id)).toEqual([p.vehicleId, third, second]);
      expect(await order()).toEqual([p.vehicleId, third, second]);
      for (const id of [second, DUMMY, "not-an-id"]) expect((await call("POST", `${BASE}/vehicles/${id}/current`, { token: other.token })).status).toBe(404);
      expect(await order()).toEqual([p.vehicleId, third, second]);
    });

    it("keeps a vehicle that has an open appointment", async () => {
      const p = await person();
      const a = (await request(p)).json.data;
      const kept = await call("DELETE", `${BASE}/vehicles/${p.vehicleId}`, { token: p.token });
      expect([kept.status, kept.json.error.message]).toEqual([409, "This vehicle has an appointment. Cancel the appointment first."]);
      await call("POST", `${BASE}/appointments/${a.id}/cancel`, { token: p.token, body: { reason: "Other" } });
      expect((await call("DELETE", `${BASE}/vehicles/${p.vehicleId}`, { token: p.token })).status).toBe(200);
      expect((await call("GET", `${BASE}/appointments/${a.id}`, { token: p.token })).json.data.vehicle).toEqual({ id: null, registration: "RJ14CB7781", name: "Maruti Suzuki Swift VXi" });
    });
  });

  // ---------- Garages ----------

  describe("garages", () => {
    const HIDDEN = ["pending", "suspended", "archived", "bookingsOff", "profileEmpty", "noModule", "planOnly", "noBranch", "branchClosed"];

    it("lists only garages that take bookings", async () => {
      const p = await person();
      expect((await search(p)).map((g) => g.name)).toEqual([`open Motors ${stamp}`, `trial Motors ${stamp}`]);
    });

    it.each(HIDDEN)("one hidden because of %s can't be opened, registered with or booked by id", async (key) => {
      const p = await person();
      const id = garages[key]!;
      const answers = [
        await call("GET", `${BASE}/garages/${id}`, { token: p.token }),
        await call("POST", `${BASE}/garages/${id}/registration`, { token: p.token, body: {} }),
        await request(p, { garageId: id, serviceIds: [], problem: "Engine makes a knocking noise" }),
      ];
      for (const r of answers) expect([r.status, r.json.error.message]).toEqual([404, "This garage no longer takes bookings."]);
      expect(await db.select().from(schema.customerLink).where(eq(schema.customerLink.garageId, id))).toEqual([]);
      expect(await db.select().from(schema.appointment).where(eq(schema.appointment.garageId, id))).toEqual([]);
    });

    it("finds by city, area, PIN code and name at any branch, and by type of work", async () => {
      const p = await person();
      const names = async (body: unknown) => (await search(p, body)).map((g) => g.id);
      expect(await names({ query: `jaipur${stamp}` })).toEqual([garages.open, garages.trial]);
      expect(await names({ query: `SANGANER${stamp}` })).toEqual([garages.open]);
      expect(await names({ query: "302029" })).toContain(garages.open);
      expect(await names({ query: `open motors ${stamp}` })).toEqual([garages.open]);
      expect(await names({ query: stamp, category: "AC" })).toHaveLength(2);
      expect(await names({ query: stamp, category: "Tyres" })).toEqual([]);
      expect(await names({ query: `%${stamp}` })).toEqual([]); // a typed % is a letter
      expect((await call("POST", `${BASE}/garages/search`, { token: p.token, body: { category: "Rockets" } })).status).toBe(422);
    });

    it("never sends a price until the garage chooses to show its prices", async () => {
      const p = await person();
      await call("POST", `${BASE}/appointments`, { token: p.token, body: booking(p), headers: { "idempotency-key": crypto.randomUUID() } });
      /** Every answer that carries this garage or its services. */
      const everywhere = async () => {
        const answers = [
          await call("GET", `${BASE}/garages/${garages.open}`, { token: p.token }),
          await call("GET", `${BASE}/garages/recent`, { token: p.token }),
          await call("POST", `${BASE}/garages/search`, { token: p.token, body: { query: `open motors ${stamp}` } }),
          await call("GET", `${BASE}/appointments`, { token: p.token }),
        ];
        for (const a of answers) expect(a.status).toBe(200);
        return { text: JSON.stringify(answers.map((a) => a.json)), garages: [answers[0]!.json.data, answers[1]!.json.data, answers[2]!.json.data[0]] };
      };
      const set = (preferences: Record<string, unknown>) => db.update(schema.garage).set({ profile: { preferences: { onlineBookings: true, ...preferences } } }).where(eq(schema.garage.id, garages.open!));
      const [before] = await db.select({ profile: schema.garage.profile }).from(schema.garage).where(eq(schema.garage.id, garages.open!));
      try {
        // Never chosen, switched off, and values that aren't a real "on".
        for (const preferences of [{}, { showPrices: false }, { showPrices: "true" }, { showPrices: 1 }, { showPrices: null }]) {
          await set(preferences);
          const { text, garages: shown } = await everywhere();
          expect(text, JSON.stringify(preferences)).not.toContain("349900");
          for (const g of shown) expect([g.showPrices, g.services[0].pricePaise, g.services[0].priceIncludesTax]).toEqual([false, null, null]);
        }
        await set({ showPrices: true });
        for (const g of (await everywhere()).garages) expect([g.showPrices, g.services[0].pricePaise, g.services[0].priceIncludesTax]).toEqual([true, 349900, false]);
        // Dearer or cheaper on some sizes: the lowest, marked as "from". Hidden again, it says nothing.
        const sizes = (sizePrices: Record<string, number> | null) => db.update(schema.garageService).set({ sizePrices }).where(eq(schema.garageService.id, ids.service));
        const shown = async () => (await everywhere()).garages.map((g) => [g.services[0].pricePaise, g.services[0].priceFrom]);
        try {
          for (const [sizePrices, expected] of [[null, [349900, false]], [{ suv: 449900 }, [349900, true]], [{ hatchback: 299900 }, [299900, true]], [{ suv: 349900 }, [349900, false]]] as const) {
            await sizes(sizePrices);
            expect(await shown(), JSON.stringify(sizePrices)).toEqual(Array(3).fill(expected));
          }
          await sizes({ suv: 449900 });
          await set({ showPrices: false });
          expect(await shown()).toEqual(Array(3).fill([null, false]));
        } finally {
          await sizes(null);
        }
      } finally {
        await db.update(schema.garage).set({ profile: before!.profile }).where(eq(schema.garage.id, garages.open!));
      }
    });

    it("lists what each branch offers, and books only what the chosen branch does", async () => {
      const p = await person();
      const only = async (branchId: string, name: string) => (await db.insert(schema.garageService).values({ garageId: garages.open!, branchId, name, minutes: 60, price: 100 }).returning())[0]!.id;
      const [atMain, atSecond] = [await only(ids.main, "Alignment"), await only(ids.second, "Battery")];
      const [shut] = await db.insert(schema.branch).values({ garageId: garages.open!, code: "SHUT", name: "Closed Down", status: "disabled" }).returning();
      const atShut = await only(shut!.id, "Clutch");
      try {
        const g = (await call("GET", `${BASE}/garages/${garages.open}`, { token: p.token })).json.data;
        expect(g.services.map((s: { id: string }) => s.id)).toEqual([atMain, atSecond, ids.service]);
        expect(g.branches.map((b: { serviceIds: string[] }) => b.serviceIds)).toEqual([[atMain, ids.service], [atSecond, ids.service]]);
        expect((await request(p, { serviceIds: [atSecond] })).json.error.message).toBe("A service you chose isn't offered at this branch. Choose again.");
        expect((await request(p, { serviceIds: [atShut] })).status).toBe(409);
        expect((await request(p, { branchId: ids.second, serviceIds: [atSecond, ids.service] })).json.data.services).toEqual(["Battery", "Periodic Service"]);
      } finally {
        await db.delete(schema.garageService).where(inArray(schema.garageService.id, [atMain, atSecond, atShut]));
        await db.delete(schema.branch).where(eq(schema.branch.id, shut!.id));
      }
    });

    it("shows public details only: no price, no hidden service, no owner, tax or bank details", async () => {
      const p = await person();
      const g = (await call("GET", `${BASE}/garages/${garages.open}`, { token: p.token })).json.data;
      expect(g).toMatchObject({ area: `Malviya${stamp}`, city: `Jaipur${stamp}`, pincode: "302017", address: "Plot 14, Tonk Road", categories: ["Periodic", "AC"], showPrices: false, branchId: ids.main });
      expect(g.services).toEqual([{ id: ids.service, name: "Periodic Service", minutes: 180, pricePaise: null, priceFrom: false, priceIncludesTax: null }]);
      expect(g.branches.map((b: { id: string }) => b.id)).toEqual([ids.main, ids.second]);
      expect(g.holidays).toEqual([{ day: ahead(20).slice(0, 10), name: "Stocktaking" }]);
      expect(JSON.stringify(g)).not.toMatch(/SECRET|349900|Sunita/);
    });
  });

  // ---------- Registering ----------

  describe("registering", () => {
    it("asks once, tells the garage's staff once, and links nothing by itself", async () => {
      const p = await person("Farhan Ali");
      // The garage already knows this number and this email: neither gives access.
      await db.insert(schema.customer).values({ garageId: garages.open!, code: `CU-${p.mobile}`, name: "GARAGE-RECORD", phone: `+91${p.mobile}`, email: p.email });
      await verify(p.email, (await askCode(p.email)).code);
      expect(await linkOf(p), "signing in links nothing").toBeUndefined();
      const register = () => call("POST", `${BASE}/garages/${garages.open}/registration`, { token: p.token, body: { vehicleId: p.vehicleId } });
      const all = await Promise.all([register(), register(), register()]);
      expect(all.map((r) => r.status).sort()).toEqual([200, 200, 201]);
      expect(all[0]!.json.data).toEqual({ garageId: garages.open, status: "requested" });
      const link = await linkOf(p);
      expect(link).toMatchObject({ status: "requested", customerId: null, accountVehicleId: p.vehicleId });
      const told = await db.select().from(schema.notification).where(eq(schema.notification.entityId, link!.id));
      expect(told.map((n) => [n.userId, n.type])).toEqual([[staffUser, "registration_requested"]]);
      expect(JSON.stringify(told)).not.toMatch(new RegExp(`${p.mobile}|${p.email}`));
      const seen = await Promise.all(["me", "vehicles", "appointments", "garages/recent", `garages/${garages.open}`].map((r) => call("GET", `${BASE}/${r}`, { token: p.token })));
      expect(JSON.stringify(seen.map((s) => s.json))).not.toContain("GARAGE-RECORD");
    });

    it.each(["declined", "revoked"] as const)("a customer the garage %s can't register or request again", async (status) => {
      const p = await person();
      await call("POST", `${BASE}/garages/${garages.open}/registration`, { token: p.token, body: {} });
      await db.update(schema.customerLink).set({ status, declineReason: "Duplicate or fake" }).where(eq(schema.customerLink.customerAccountId, p.id));
      const answers = [await call("POST", `${BASE}/garages/${garages.open}/registration`, { token: p.token, body: {} }), await request(p)];
      for (const r of answers) {
        expect(r.status).toBe(409);
        expect(JSON.stringify(r.json)).not.toContain("fake");
      }
      expect(await db.select().from(schema.appointment).where(eq(schema.appointment.customerLinkId, (await linkOf(p))!.id))).toEqual([]);
    });

    it("refuses someone else's vehicle", async () => {
      const [a, b] = [await person(), await person()];
      expect((await call("POST", `${BASE}/garages/${garages.open}/registration`, { token: a.token, body: { vehicleId: b.vehicleId } })).status).toBe(409);
      expect((await request(a, { vehicleId: b.vehicleId })).status).toBe(409);
      expect(await linkOf(a)).toBeUndefined();
    });
  });

  // ---------- Appointments ----------

  describe("appointments", () => {
    it("is always a request, makes the registration, tells the garage and answers without internal fields", async () => {
      const p = await person("Neha Gupta");
      const at = ahead(2, "11:30");
      const r = await request(p, { preferredTime: at, status: "confirmed", notes: "x", customerId: DUMMY });
      expect(r.status, JSON.stringify(r.json)).toBe(201);
      expect(r.json.data).toEqual({
        id: expect.any(String),
        garage: { id: garages.open, name: `open Motors ${stamp}`, area: `Malviya${stamp}`, city: `Jaipur${stamp}`, address: "Plot 14, Tonk Road", phone: "+911410000001" },
        vehicle: { id: p.vehicleId, registration: "RJ14CB7781", name: "Maruti Suzuki Swift VXi" },
        services: ["Periodic Service"],
        problem: null,
        requestedFor: at,
        status: "requested",
        requestedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/),
        confirmedFor: null, confirmedAt: null, closedAt: null, cancelledBy: null, cancelReason: null, declineReason: null,
      });
      const [row] = await db.select().from(schema.appointment).where(eq(schema.appointment.id, r.json.data.id));
      expect(row).toMatchObject({ status: "requested", bookedVia: "customer_app", branchId: ids.main, notes: null, customerId: null, contactName: "Neha Gupta", contactPhone: `+91${p.mobile}`, registrationNo: "RJ14-CB-7781" });
      const told = await db.select().from(schema.notification).where(eq(schema.notification.entityId, row!.id));
      expect(told.map((n) => [n.userId, n.type])).toEqual([[staffUser, "appointment_requested"]]);
      expect((await linkOf(p))!.status).toBe("requested");
      expect((await call("GET", `${BASE}/garages/recent`, { token: p.token })).json.data.id).toBe(garages.open);
    });

    it("refuses past times, closed hours, closed days and holidays, with the reason", async () => {
      const p = await person();
      const refused = async (preferredTime: string) => {
        const r = await request(p, { preferredTime });
        expect(r.status, preferredTime).toBe(409);
        return r.json.error.message as string;
      };
      expect(await refused(ahead(-3, "10:00", 1).replace(/^\d{4}/, "2020"))).toBe("This time has passed. Choose a later one.");
      expect(await refused(ahead(2, "08:59"))).toContain("Open 9:00 am to 7:00 pm");
      expect(await refused(ahead(2, "19:00"))).toContain("Open 9:00 am to 7:00 pm");
      expect(await refused(ahead(1, "10:00", 0))).toBe("Closed on Sundays. Choose another time.");
      expect(await refused(ahead(20))).toBe("Closed that day: Stocktaking. Choose another time.");
      for (const preferredTime of ["tomorrow", "2027-01-02", "2027-13-45T10:00", null]) expect((await request(p, { preferredTime })).status).toBe(422);
      expect(await linkOf(p), "a refused request registers nobody").toBeUndefined();
    });

    it("checks the services and the problem", async () => {
      const p = await person();
      for (const serviceIds of [[], [ids.offService], [ids.hiddenService], [ids.service, DUMMY]]) expect((await request(p, { serviceIds })).status).toBe(409);
      const atTrial = (problem?: string) => request(p, { garageId: garages.trial, serviceIds: [], problem });
      expect((await atTrial()).json.error.message).toBe("Describe the problem.");
      expect((await atTrial("noise")).json.error.message).toBe("Add a little more detail.");
      // A service it doesn't have is refused, not dropped, even beside a description.
      expect((await request(p, { garageId: garages.trial, problem: "Grinding noise from the front left wheel" })).status).toBe(409);
      expect((await atTrial("Grinding noise from the front left wheel")).json.data).toMatchObject({ services: [], problem: "Grinding noise from the front left wheel" });
    });

    it("books the branch chosen, never another garage's", async () => {
      const p = await person();
      const r = await request(p, { branchId: ids.second });
      expect(r.json.data.garage.area).toBe(`Sanganer${stamp}`);
      const [elsewhere] = await db.select({ id: schema.branch.id }).from(schema.branch).where(eq(schema.branch.garageId, garages.trial!));
      expect((await request(p, { branchId: elsewhere!.id })).status).toBe(409);
    });

    it("one customer can't see, cancel or remove anything of another's", async () => {
      const [a, b] = [await person("Asha Patel"), await person("Vikram Singh")];
      const mine = (await request(a)).json.data.id as string;
      expect((await call("GET", `${BASE}/appointments/${mine}`, { token: b.token })).status).toBe(404);
      expect((await call("POST", `${BASE}/appointments/${mine}/cancel`, { token: b.token, body: { reason: "Other" } })).status).toBe(404);
      expect((await call("DELETE", `${BASE}/vehicles/${a.vehicleId}`, { token: b.token })).status).toBe(404);
      expect((await call("GET", `${BASE}/appointments`, { token: b.token })).json.data).toEqual([]);
      expect((await call("GET", `${BASE}/garages/recent`, { token: b.token })).json.data).toBeNull();
      expect((await call("GET", `${BASE}/vehicles`, { token: b.token })).json.data.map((v: { id: string }) => v.id)).toEqual([b.vehicleId]);
      expect((await call("GET", `${BASE}/appointments/${mine}`, { token: a.token })).json.data.status).toBe("requested");
      expect((await call("GET", `${BASE}/vehicles`, { token: a.token })).json.data).toHaveLength(1);
      expect((await call("GET", `${BASE}/appointments/not-an-id`, { token: a.token })).status).toBe(404);
    });

    it("a visit the garage booked by phone for the same number never shows, even once linked", async () => {
      const p = await person();
      const [c] = await db.insert(schema.customer).values({ garageId: garages.open!, code: `CP-${p.mobile}`, name: "Garage Name", phone: `+91${p.mobile}` }).returning();
      const at = new Date(Date.now() + 3 * 864e5);
      await db.insert(schema.appointment).values({ garageId: garages.open!, branchId: ids.main, status: "confirmed", customerId: c!.id, contactName: "Garage Name", contactPhone: `+91${p.mobile}`, notes: "STAFF-NOTE", requestedFor: at, scheduledFor: at });
      await request(p);
      const list = () => call("GET", `${BASE}/appointments`, { token: p.token });
      expect((await list()).json.data).toHaveLength(1);
      const link = await linkOf(p);
      await asStaff((tx, ctx, s) => s.acceptRegistration(tx, ctx, link!.id, { customerId: c!.id, addVehicle: false }));
      const after = await list();
      expect(after.json.data).toHaveLength(1);
      expect(JSON.stringify(after.json)).not.toMatch(/STAFF-NOTE|Garage Name|Sunita/);
      // Linked: the next request carries the garage's record for staff, and still doesn't show it.
      const next = await request(p, { preferredTime: ahead(4) });
      const [row] = await db.select().from(schema.appointment).where(eq(schema.appointment.id, next.json.data.id));
      expect(row!.customerId).toBe(c!.id);
      expect((await call("POST", `${BASE}/garages/${garages.open}/registration`, { token: p.token, body: {} })).json.data.status).toBe("linked");
    });

    it("goes from request to the garage's confirmation at another time to cancellation, by the shared rules", async () => {
      const p = await person();
      const id = (await request(p)).json.data.id as string;
      const moved = ahead(5, "15:00");
      await asStaff((tx, ctx, s) => s.confirmAppointment(tx, ctx, id, slot(moved)));
      expect((await call("GET", `${BASE}/appointments/${id}`, { token: p.token })).json.data).toMatchObject({ status: "confirmed", confirmedFor: moved, requestedFor: ahead(2) });
      expect((await call("POST", `${BASE}/appointments/${id}/cancel`, { token: p.token, body: { reason: "Because" } })).status).toBe(422);
      const done = await call("POST", `${BASE}/appointments/${id}/cancel`, { token: p.token, body: { reason: "Change of plans" } });
      expect(done.json.data).toMatchObject({ status: "cancelled", cancelledBy: "customer", cancelReason: "Change of plans" });
      const again = await call("POST", `${BASE}/appointments/${id}/cancel`, { token: p.token, body: { reason: "Other" } });
      expect([again.status, again.json.error.message]).toEqual([409, "This appointment is already cancelled."]);
      await expect(asStaff((tx, ctx, s) => s.confirmAppointment(tx, ctx, id, slot(moved)))).rejects.toThrow(/cancelled/);
      const trail = await db.select().from(schema.activityLog).where(eq(schema.activityLog.entityId, id));
      expect(trail.filter((t) => t.actorLabel === "Customer (CarVolf app)").map((t) => t.action).sort()).toEqual(["create", "status_change"]);
    });

    it("shows a decline reason, but not the garage's own reason for cancelling", async () => {
      const p = await person();
      const [one, two] = [(await request(p)).json.data.id as string, (await request(p, { preferredTime: ahead(3) })).json.data.id as string];
      await asStaff((tx, ctx, s) => s.declineAppointment(tx, ctx, one, "Fully booked that day"));
      await asStaff((tx, ctx, s) => s.cancelAppointment(tx, ctx, two, "Customer went elsewhere"));
      expect((await call("GET", `${BASE}/appointments/${one}`, { token: p.token })).json.data).toMatchObject({ status: "declined", declineReason: "Fully booked that day" });
      const cancelled = (await call("GET", `${BASE}/appointments/${two}`, { token: p.token })).json.data;
      expect(cancelled).toMatchObject({ status: "cancelled", cancelledBy: "garage", cancelReason: null, declineReason: null });
      expect(JSON.stringify(cancelled)).not.toContain("elsewhere");
    });
  });

  // ---------- Repeats and limits ----------

  describe("repeats and limits", () => {
    const madeBy = async (p: Person) => {
      const link = await linkOf(p);
      return link ? db.select().from(schema.appointment).where(eq(schema.appointment.customerLinkId, link.id)) : [];
    };

    it("one key makes one appointment, however often and however fast it is sent", async () => {
      const p = await person();
      const key = crypto.randomUUID();
      const burst = await Promise.all(Array.from({ length: 6 }, () => request(p, {}, key)));
      expect(burst.every((r) => r.status === 201 || (r.status === 409 && r.json.error.code === "request_in_progress"))).toBe(true);
      const replay = await request(p, {}, key);
      expect(replay.status).toBe(201);
      expect(replay.headers.get("idempotent-replay")).toBe("true");
      expect(await madeBy(p)).toHaveLength(1);
      const other = await request(p, { preferredTime: ahead(6) }, key);
      expect([other.status, other.json.error.code]).toEqual([422, "idempotency_key_reused"]);
      expect((await call("POST", `${BASE}/appointments`, { token: p.token, body: booking(p) })).status).toBe(400);
    });

    it("a retry after a crash finds the appointment the first try saved", async () => {
      const p = await person();
      const key = crypto.randomUUID();
      const first = (await request(p, {}, key)).json.data.id;
      // As left by a server that died before storing its answer, once the claim has lapsed.
      await db.update(schema.apiIdempotency).set({ state: "in_progress", responseBody: null, lockedUntil: new Date(Date.now() - 1000) }).where(eq(schema.apiIdempotency.principalId, p.id));
      expect((await request(p, {}, key)).json.data.id).toBe(first);
      expect(await madeBy(p)).toHaveLength(1);
    });

    it("two customers sending the same key get their own appointments", async () => {
      const [a, b] = [await person(), await person()];
      const key = crypto.randomUUID();
      const [x, y] = [await request(a, {}, key), await request(b, {}, key)];
      expect([x.status, y.status]).toEqual([201, 201]);
      expect(x.json.data.id).not.toBe(y.json.data.id);
    });

    it("stops at five requests waiting, also when they arrive together", async () => {
      const p = await person();
      const all = await Promise.all(Array.from({ length: 8 }, () => request(p)));
      expect(all.filter((r) => r.status === 201)).toHaveLength(5);
      expect(all.filter((r) => r.status === 409)).toHaveLength(3);
      expect(await madeBy(p)).toHaveLength(5);
    });

    it("stops a garage's requests at 50 a day, and a refused one leaves nothing behind", async () => {
      const [last, over] = [await person(), await person()];
      await db.insert(schema.rateLimit).values({ id: `t${stamp}`, key: `app:customer-requests:garage:${garages.open}`, count: 49, lastRequest: Date.now() + 3_600_000 });
      expect((await request(last)).status).toBe(201);
      const r = await request(over);
      expect([r.status, r.json.error.message]).toEqual([429, "This garage has too many requests today. Call it, or try again tomorrow."]);
      expect(await linkOf(over)).toBeUndefined();
      const [counter] = await db.select().from(schema.rateLimit).where(eq(schema.rateLimit.key, `app:customer-requests:garage:${garages.open}`));
      expect(counter!.count, "a refusal isn't counted").toBe(50);
    });

    it("stops a customer at 10 requests a day even if they cancel each one", async () => {
      const p = await person();
      const statuses: number[] = [];
      for (let i = 0; i < 11; i++) {
        const r = await request(p);
        statuses.push(r.status);
        if (r.status === 201) await call("POST", `${BASE}/appointments/${r.json.data.id}/cancel`, { token: p.token, body: { reason: "Other" } });
      }
      expect(statuses).toEqual([...Array<number>(10).fill(201), 429]);
      // Deleting the account and signing up again with the same address doesn't start the count again, and nor does another number.
      expect((await call("PATCH", `${BASE}/me`, { token: p.token, body: { name: "Ramesh Sharma", mobile: newMobile() } })).status).toBe(200);
      expect((await request(p)).status).toBe(429);
      expect((await call("DELETE", `${BASE}/me`, { token: p.token })).status).toBe(200);
      const again = await person("Ramesh Sharma", p.email);
      expect(again.id).not.toBe(p.id);
      expect((await request(again)).status).toBe(429);
    });
  });

  it("a garage backup restores after a customer deleted their account, and links nobody to the wrong record", async () => {
    const [stays, leaves] = [await person("Imran Khan"), await person("Pooja Nair")];
    const [kept, orphan] = [(await request(stays)).json.data.id as string, (await request(leaves)).json.data.id as string];
    const link = await linkOf(stays);
    const accepted = await asStaff((tx, ctx, s) => s.acceptRegistration(tx, ctx, link!.id, { customerId: null, addVehicle: true }));
    const { createBackup } = await import("@bms-carvolf/core/server/backup/create");
    const { openBackupFor, restoreBackup } = await import("@bms-carvolf/core/server/backup/restore");
    const garageId = garages.open!;
    const backup = await createBackup({ garageId, kind: "manual", userId: staffUser });
    expect((await call("DELETE", `${BASE}/me`, { token: leaves.token })).status).toBe(200);

    const actor = { user: { id: staffUser, name: "Sunita Rao", email: "" }, garage: { id: garageId, name: "", code: "", status: "active" }, staff: null };
    const { runAsSurface } = await import("@bms-carvolf/core/server/surface");
    await runAsSurface("garage", () => restoreBackup({ garageId, opened: openBackupFor(garageId, backup.file), backupId: backup.id, safetyBackupId: backup.id, actor }));

    // The one who stayed: same registration, same garage record, same appointment.
    expect(await linkOf(stays)).toMatchObject({ status: "linked", customerId: accepted.customerId });
    expect(await db.select({ name: schema.customer.name }).from(schema.customer).where(eq(schema.customer.id, accepted.customerId))).toEqual([{ name: "Imran Khan" }]);
    expect((await call("GET", `${BASE}/appointments`, { token: stays.token })).json.data.map((a: { id: string }) => a.id)).toEqual([kept]);
    // The one who left: the garage's record comes back as it was then, open again, tied to nobody.
    const [old] = await db.select().from(schema.appointment).where(eq(schema.appointment.id, orphan));
    expect(old).toMatchObject({ status: "requested", customerLinkId: null });
    const back = await person("Pooja Nair", leaves.email);
    expect((await call("GET", `${BASE}/appointments`, { token: back.token })).json.data).toEqual([]);
  });

  it("puts no number, name or code in the request log", async () => {
    info.mockClear();
    const p = await person("Logged Name");
    await search(p, { query: "Logged Search" });
    const lines = info.mock.calls.map((c) => String(c[0]));
    expect(lines.length).toBeGreaterThan(3);
    expect(lines.join("\n")).not.toMatch(new RegExp(`${p.mobile}|${p.email}|Logged`));
  });
});
