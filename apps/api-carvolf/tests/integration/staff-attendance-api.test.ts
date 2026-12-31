import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { and, eq, inArray } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "@bms-carvolf/database/schema";
import { dayIST, shiftMonth } from "@bms-carvolf/core/features/attendance/rules";

/*
 * The Staff list and self-service attendance through the mobile API: the real sign-in and routes
 * against the test database. The attendance maths is unit-tested in BMS-CarVolf.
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
type Who = "admin" | "engineer" | "other";
const CODE = "ABCD2345";
const HERE = { latitude: 18.559, longitude: 73.7868 };

describe.skipIf(!url)("staff and attendance through the mobile API (integration)", () => {
  const pool = new Pool({ connectionString: url, max: 1 });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  const stamp = Date.now().toString().slice(-8);
  const password = `Attendance-api-${stamp}`;
  const users: Record<Who, { id: string; token: string; staffId: string }> = {
    admin: { id: "", token: "", staffId: "" },
    engineer: { id: "", token: "", staffId: "" },
    other: { id: "", token: "", staffId: "" },
  };
  const ids = { a: "", b: "" };
  const routes = {} as Record<"signIn" | "me" | "in" | "out" | "staff" | "search", Handler>;
  const today = dayIST(new Date());

  async function send(who: Who | null, method: string, handler: Handler, path: string, body?: unknown) {
    const headers = new Headers({ "user-agent": "CarVolf/1.0 (Android)", "x-forwarded-for": "203.0.113.9", "x-carvolf-surface": "garage" });
    if (who) headers.set("authorization", `Bearer ${users[who].token}`);
    if (body !== undefined) headers.set("content-type", "application/json");
    h.headers = headers;
    const res = await handler(new Request(`http://localhost:6003/api/v1/${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), { params: Promise.resolve({}) });
    return { status: res.status, json: await res.json() };
  }
  const me = (who: Who = "engineer", month = "") => send(who, "GET", routes.me, `attendance/me${month && `?month=${month}`}`);
  const checkIn = (body: unknown = { code: CODE }, who: Who = "engineer") => send(who, "POST", routes.in, "attendance/check-in", body);
  const checkOut = (body: unknown = { code: CODE }, who: Who = "engineer") => send(who, "POST", routes.out, "attendance/check-out", body);
  const setRules = async (over: Record<string, unknown> = {}) => {
    await db.delete(schema.garageSetting).where(eq(schema.garageSetting.garageId, ids.a));
    // No week off, so "today" means the same on every day the test runs.
    await db.insert(schema.garageSetting).values({ garageId: ids.a, key: "attendance", value: { weekOff: [], requireQr: true, requireLocation: false, qrToken: CODE, ...over } });
  };
  const recorded = () => db.select().from(schema.staffAttendance).where(eq(schema.staffAttendance.garageId, ids.a));
  const switchAttendance = (enabled: boolean) =>
    db.update(schema.garageModuleOverride).set({ enabled }).where(and(eq(schema.garageModuleOverride.garageId, ids.a), eq(schema.garageModuleOverride.moduleKey, "attendance")));

  beforeAll(async () => {
    Object.assign(process.env, VARS);
    const { authFor } = await import("@bms-carvolf/core/server/auth/auth");
    routes.signIn = (await import("@/app/api/v1/auth/sign-in/route")).POST as Handler;
    routes.me = (await import("@/app/api/v1/attendance/me/route")).GET as Handler;
    routes.in = (await import("@/app/api/v1/attendance/check-in/route")).POST as Handler;
    routes.out = (await import("@/app/api/v1/attendance/check-out/route")).POST as Handler;
    routes.staff = (await import("@/app/api/v1/staff/route")).GET as Handler;
    routes.search = (await import("@/app/api/v1/staff/search/route")).POST as Handler;

    const [a, b] = await db
      .insert(schema.garage)
      .values([
        { code: `ATA${stamp}`, name: "Shree Ganesh Motors", status: "active" },
        { code: `ATB${stamp}`, name: "Balaji Auto Works", status: "active" },
      ])
      .returning();
    ids.a = a!.id;
    ids.b = b!.id;
    await db.insert(schema.garageModuleOverride).values(
      [ids.a, ids.b].flatMap((garageId) => ["staff", "attendance"].map((moduleKey) => ({ garageId, moduleKey, enabled: true }))),
    );
    await db.insert(schema.branch).values([ids.a, ids.b].map((garageId) => ({ garageId, code: "MAIN", name: "Baner", isPrimary: true })));

    const people: [Who, string, string, Record<string, string[]>][] = [
      ["admin", ids.a, "Mahesh Sharma", { staff: ["view"], attendance: ["view"] }],
      ["engineer", ids.a, "Ravi Patil", {}],
      ["other", ids.b, "Neha Joshi", { staff: ["view"] }],
    ];
    for (const [i, [who, garageId, name, permissions]] of people.entries()) {
      const email = `attendance-api-${who}-${stamp}@example.test`;
      users[who].id = (await authFor("garage").api.signUpEmail({ body: { email, password, name }, headers: new Headers() })).user.id;
      const [r] = await db.insert(schema.role).values({ garageId, key: `att_${who}`, name: `Role ${who}`, permissions: permissions as never }).returning();
      const [s] = await db.insert(schema.staff).values({ garageId, userId: users[who].id, roleId: r!.id, name, phone: `+91981111110${i}`, employeeCode: `EMP-${i}`, status: "active" }).returning();
      users[who].staffId = s!.id;
      const signedIn = await send(null, "POST", routes.signIn, "auth/sign-in", { email, password });
      expect(signedIn.status, JSON.stringify(signedIn.json)).toBe(200);
      users[who].token = signedIn.json.data.token;
    }
    await db.insert(schema.staff).values({ garageId: ids.a, name: "Amit Verma", phone: "+919811111199", employeeCode: "EMP-9", status: "disabled" });
  }, 60_000);

  beforeEach(async () => {
    await db.delete(schema.staffAttendance).where(eq(schema.staffAttendance.garageId, ids.a));
    await db.delete(schema.holiday).where(eq(schema.holiday.garageId, ids.a));
    await switchAttendance(true);
    await setRules();
  });

  afterAll(async () => {
    for (const [k, v] of Object.entries(saved)) if (v === undefined) delete process.env[k]; else process.env[k] = v;
    const garages = [ids.a, ids.b].filter(Boolean);
    if (garages.length) await db.delete(schema.garage).where(inArray(schema.garage.id, garages)).catch(() => undefined);
    await pool.end();
  });

  it("checks a person with no attendance rights in and out with the poster's code", async () => {
    const before = await me();
    expect(before.status, JSON.stringify(before.json)).toBe(200);
    expect(before.json.data.today).toMatchObject({ day: today, kind: "open", next: "in", checkIn: null, workedMinutes: null, requireQr: true, requireLocation: false, qrReady: true });

    const checkedIn = await checkIn({ code: "abcd2345" });
    expect(checkedIn.status, JSON.stringify(checkedIn.json)).toBe(200);
    expect(checkedIn.json.message).toMatch(/^Ravi Patil checked in at /);
    const during = (await me()).json.data;
    expect(during.today).toMatchObject({ next: "out", checkOut: null });
    expect(during.today.checkIn).toMatch(/Z$/);
    expect(during.days.find((d: { day: string }) => d.day === today).checkIn).toBe(during.today.checkIn);

    expect((await checkIn()).status).toBe(409);
    expect((await checkOut()).status).toBe(200);
    expect((await me()).json.data.today.next).toBe("done");
    expect((await checkOut()).status).toBe(409);
    const rows = await recorded();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ staffId: users.engineer.staffId, day: today, source: "self", checkOutSource: "self", qrVerified: true });
  });

  it("refuses a missing or wrong code, and records nothing", async () => {
    for (const body of [{}, { code: "WRONG234" }]) {
      const res = await checkIn(body);
      expect(res.status).toBe(422);
      expect(res.json.error.fieldErrors.code).toHaveLength(1);
    }
    expect(await recorded()).toEqual([]);
  });

  it("asks for the location only when the garage does, and refuses one too far away", async () => {
    await setRules({ requireLocation: true, ...HERE, radiusM: 200 });
    const missing = await checkIn();
    expect(missing.status).toBe(422);
    expect(missing.json.error.fieldErrors.location).toHaveLength(1);
    expect((await checkIn({ code: CODE, latitude: 19.076, longitude: 72.8777 })).status).toBe(422);
    expect((await checkIn({ code: CODE, latitude: 500, longitude: 0 })).status).toBe(422);
    expect(await recorded()).toEqual([]);
    expect((await checkIn({ code: CODE, ...HERE })).status).toBe(200);
    expect((await recorded())[0]!.checkInDistanceM).toBe(0);
  });

  it("can only ever act on the caller's own record", async () => {
    expect((await checkIn({ code: CODE, staffId: users.admin.staffId })).status).toBe(200);
    expect((await recorded()).map((r) => r.staffId)).toEqual([users.engineer.staffId]);
    expect((await me("admin")).json.data).toMatchObject({ name: "Mahesh Sharma", today: { next: "in" } });
    // This garage's code doesn't work at another garage.
    await db.insert(schema.garageSetting).values({ garageId: ids.b, key: "attendance", value: { requireQr: true, qrToken: "WXYZ6789" } });
    expect((await checkIn({ code: CODE }, "other")).status).toBe(422);
  });

  it("never returns the poster's code or the garage's coordinates", async () => {
    await setRules({ requireLocation: true, ...HERE });
    const text = JSON.stringify((await me()).json);
    expect(text).not.toContain(CODE);
    expect(text).not.toContain(String(HERE.latitude));
  });

  it("gives a whole month with holidays, absences and totals", async () => {
    const month = shiftMonth(today.slice(0, 7), -1);
    await db.insert(schema.holiday).values({ garageId: ids.a, day: `${month}-05`, name: "Founders Day" });
    await db.insert(schema.staffAttendance).values([
      { garageId: ids.a, staffId: users.engineer.staffId, day: `${month}-01`, status: "present", source: "manager" },
      { garageId: ids.a, staffId: users.engineer.staffId, day: `${month}-02`, status: "leave", leaveType: "sick", source: "leave" },
    ]);
    const { data } = (await me("engineer", month)).json;
    expect(data.month).toBe(month);
    expect(data.days[0]).toMatchObject({ day: `${month}-01`, kind: "present" });
    expect(data.days[1]).toMatchObject({ kind: "leave", leaveType: "sick" });
    expect(data.days[2].kind).toBe("absent");
    expect(data.days[4]).toMatchObject({ kind: "holiday", holiday: "Founders Day" });
    expect(data.summary).toMatchObject({ present: 1, leave: 1, absent: data.days.length - 3 });
    expect(data.today.day).toBe(today);
    expect((await me("engineer", "2026-13")).json.data.month).toBe(today.slice(0, 7));
  });

  it("answers 403 when the garage doesn't use Attendance", async () => {
    await switchAttendance(false);
    expect((await me()).status).toBe(403);
    const refused = await checkIn();
    expect(refused.status).toBe(409);
    expect(refused.json.error.message).toBe("Attendance isn't switched on for this garage.");
    expect(await recorded()).toEqual([]);
  });

  it("lists and searches this garage's staff for staff/view only", async () => {
    const list = await send("admin", "GET", routes.staff, "staff?q=Ravi");
    expect(list.status, JSON.stringify(list.json)).toBe(200);
    expect(list.json.data.rows.map((s: { name: string }) => s.name)).toEqual(["Amit Verma", "Mahesh Sharma", "Ravi Patil"]);
    expect(Object.keys(list.json.data.rows[0]).sort()).toEqual(["branches", "department", "designation", "employeeCode", "id", "name", "phone", "roleName", "status"]);
    const active = await send("admin", "GET", routes.staff, "staff?status=active&size=10");
    expect(active.json.data).toMatchObject({ total: 2, page: 1, size: 10 });
    const found = await send("admin", "POST", routes.search, "staff/search", { q: "ravi" });
    expect(found.json.data.rows).toMatchObject([{ name: "Ravi Patil", employeeCode: "EMP-1", roleName: "Role engineer", status: "active" }]);
    expect((await send("other", "GET", routes.staff, "staff")).json.data.rows.map((s: { name: string }) => s.name)).toEqual(["Neha Joshi"]);

    expect((await send("engineer", "GET", routes.staff, "staff")).status).toBe(403);
    expect((await send("engineer", "POST", routes.search, "staff/search", { q: "a" })).status).toBe(403);
    expect((await send(null, "GET", routes.staff, "staff")).status).toBe(401);
    expect((await send(null, "GET", routes.me, "attendance/me")).status).toBe(401);
  });
});
