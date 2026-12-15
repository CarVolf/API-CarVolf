import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { inArray } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "@bms-carvolf/database/schema";

/*
 * Mobile API (docs/architecture/mobile-api-v1.md, section 3): a bearer request names its garage and
 * branch in X-CarVolf-Garage / X-CarVolf-Branch instead of cookies. This runs the real DAL
 * (getContext) against the database; only the edges are faked: Next's headers/cookies, cacheLife,
 * and Better Auth's session read, which records the headers it was given.
 *
 * Covers: headers choose among the person's own garages and branches; cookies never decide a bearer
 * request (neither its identity nor its garage); a garage the person isn't staff of is ignored; a
 * bearer request never enters support mode; the browser keeps working from cookies.
 */
const current = vi.hoisted(() => ({
  user: null as null | { id: string; name: string; email: string },
  sessionId: "",
  headers: new Headers(),
  cookies: {} as Record<string, string>,
  seenByAuth: null as Headers | null,
}));
vi.mock("next/headers", () => ({
  headers: async () => current.headers,
  cookies: async () => ({ get: (name: string) => (name in current.cookies ? { name, value: current.cookies[name] } : undefined) }),
}));
vi.mock("next/cache", () => ({ cacheLife: () => undefined, cacheTag: () => undefined }));
vi.mock("@bms-carvolf/core/server/auth/auth", () => ({
  auth: {
    api: {
      getSession: async ({ headers }: { headers: Headers }) => {
        current.seenByAuth = headers;
        return current.user ? { user: current.user, session: { id: current.sessionId } } : null;
      },
    },
  },
}));

const url = process.env.TEST_DATABASE_URL;
const originalSurface = process.env.APP_SURFACE;

describe.skipIf(!url)("mobile API: garage and branch from headers (integration)", () => {
  const pool = new Pool({ connectionString: url, max: 1 });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  const stamp = Date.now().toString().slice(-8);
  const person = `mob-${stamp}`;
  const outsider = `mob-out-${stamp}`;
  const g = { a: "", b: "", foreign: "" };
  const branchB = { main: "", second: "" };
  let grantId = "";

  /** Fresh module state per call, so React's per-request cache() never carries a result over. */
  async function contextFor(request: { bearer?: boolean; headers?: Record<string, string>; cookies?: Record<string, string> }) {
    vi.resetModules();
    current.user = { id: person, name: person, email: `${person}@example.test` };
    current.sessionId = `mob-s-${stamp}`;
    current.headers = new Headers({ ...(request.bearer ? { authorization: "Bearer token.signature" } : {}), ...(request.cookies ? { cookie: "cvbms-local.session_token=x" } : {}), ...request.headers });
    current.cookies = request.cookies ?? {};
    const { getContext } = await import("@bms-carvolf/core/server/auth/session");
    return getContext();
  }

  beforeAll(async () => {
    process.env.APP_SURFACE = "all";
    await db.insert(schema.user).values([person, outsider].map((id) => ({ id, name: id, email: `${id}@example.test` })));
    await db.insert(schema.session).values({ id: `mob-s-${stamp}`, token: `mob-s-${stamp}`, userId: person, app: "local", expiresAt: new Date(Date.now() + 3_600_000) });
    const garages = await db
      .insert(schema.garage)
      .values([
        { code: `MA${stamp}`, name: "A Mobile Test Garage", status: "active" },
        { code: `MB${stamp}`, name: "B Mobile Test Garage", status: "active" },
        { code: `MF${stamp}`, name: "F Foreign Garage", status: "active" },
      ])
      .returning();
    [g.a, g.b, g.foreign] = garages.map((x) => x.id) as [string, string, string];
    const branches = await db
      .insert(schema.branch)
      .values([
        { garageId: g.a, code: "MAIN", name: "A Main", isPrimary: true },
        { garageId: g.b, code: "MAIN", name: "B Main", isPrimary: true },
        { garageId: g.b, code: "SEC", name: "B Second", isPrimary: false },
        { garageId: g.foreign, code: "MAIN", name: "F Main", isPrimary: true },
      ])
      .returning();
    branchB.main = branches[1]!.id;
    branchB.second = branches[2]!.id;
    const roles = await db
      .insert(schema.role)
      .values([g.a, g.b, g.foreign].map((garageId) => ({ garageId, key: "garage_admin", name: "Garage Admin", permissions: { job_sheets: ["view"] } })))
      .returning();
    await db.insert(schema.staff).values([
      { garageId: g.a, userId: person, roleId: roles[0]!.id, name: "Mobile Person", phone: "+919811100101", employeeCode: "EMP-0101", status: "active" },
      { garageId: g.b, userId: person, roleId: roles[1]!.id, name: "Mobile Person", phone: "+919811100102", employeeCode: "EMP-0102", status: "active" },
      { garageId: g.foreign, userId: outsider, roleId: roles[2]!.id, name: "Someone Else", phone: "+919811100103", employeeCode: "EMP-0103", status: "active" },
    ]);
    // The person is also a Super Admin with an open support grant on the foreign garage.
    await db.insert(schema.platformAdmin).values({ userId: person, role: "super_admin", status: "active", areas: [] });
    const [grant] = await db.insert(schema.supportGrant).values({ garageId: g.foreign, adminUserId: person, reason: "Test", expiresAt: new Date(Date.now() + 3_600_000) }).returning();
    grantId = grant!.id;
  });

  afterEach(() => {
    current.user = null;
    current.seenByAuth = null;
  });

  afterAll(async () => {
    const garageIds = [g.a, g.b, g.foreign];
    await db.delete(schema.supportGrant).where(inArray(schema.supportGrant.garageId, garageIds));
    await db.delete(schema.platformAdmin).where(inArray(schema.platformAdmin.userId, [person, outsider]));
    await db.delete(schema.session).where(inArray(schema.session.userId, [person, outsider]));
    await db.delete(schema.staff).where(inArray(schema.staff.garageId, garageIds));
    await db.delete(schema.role).where(inArray(schema.role.garageId, garageIds));
    await db.delete(schema.branch).where(inArray(schema.branch.garageId, garageIds));
    await db.delete(schema.garage).where(inArray(schema.garage.id, garageIds));
    await db.delete(schema.user).where(inArray(schema.user.id, [person, outsider]));
    await pool.end();
    if (originalSurface === undefined) delete process.env.APP_SURFACE;
    else process.env.APP_SURFACE = originalSurface;
  });

  it("chooses the garage and branch named in the headers", async () => {
    const ctx = await contextFor({ bearer: true, headers: { "x-carvolf-garage": g.b, "x-carvolf-branch": branchB.second } });
    expect(ctx?.garage?.id).toBe(g.b);
    expect(ctx?.branch?.id).toBe(branchB.second);
  });

  it("identifies a bearer request by its token alone: the session read never sees cookies", async () => {
    await contextFor({ bearer: true, cookies: { cv_garage: g.b } });
    expect(current.seenByAuth?.get("authorization")).toBe("Bearer token.signature");
    expect(current.seenByAuth?.get("cookie")).toBeNull();
  });

  it("ignores garage and branch cookies on a bearer request", async () => {
    const ctx = await contextFor({ bearer: true, cookies: { cv_garage: g.b, cv_branch: branchB.second } });
    expect(ctx?.garage?.id).toBe(g.a); // first membership by name, as with no preference
  });

  it("ignores a garage the person isn't staff of", async () => {
    const ctx = await contextFor({ bearer: true, headers: { "x-carvolf-garage": g.foreign } });
    expect(ctx?.garage?.id).toBe(g.a);
    expect(ctx?.support).toBe(false);
  });

  it("ignores a branch from another garage", async () => {
    const ctx = await contextFor({ bearer: true, headers: { "x-carvolf-garage": g.a, "x-carvolf-branch": branchB.second } });
    expect(ctx?.garage?.id).toBe(g.a);
    expect(ctx?.branch?.name).toBe("A Main");
  });

  it("never enters support mode on a bearer request", async () => {
    const ctx = await contextFor({ bearer: true, cookies: { cv_support: grantId } });
    expect(ctx?.support).toBe(false);
    expect(ctx?.garage?.id).toBe(g.a);
  });

  it("keeps the browser on cookies: garage cookie and support mode work as before", async () => {
    const byCookie = await contextFor({ cookies: { cv_garage: g.b } });
    expect(byCookie?.garage?.id).toBe(g.b);
    const ignoredHeader = await contextFor({ headers: { "x-carvolf-garage": g.b } });
    expect(ignoredHeader?.garage?.id).toBe(g.a);
    const support = await contextFor({ cookies: { cv_support: grantId } });
    expect(support?.support).toBe(true);
    expect(support?.garage?.id).toBe(g.foreign);
  });
});
