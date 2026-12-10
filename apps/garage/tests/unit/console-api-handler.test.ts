import { beforeEach, describe, expect, it, vi } from "vitest";

/*
 * The CarVolf Console app API's wrapper (src/server/api/console-handler.ts, design section 4). The real
 * wrapper and the real routes for /me-free paths run; the session, the area check, the rate limit and
 * the audit trail are faked. Real sign-in is covered by tests/integration/console-api-auth.test.ts.
 */
type Ctx = {
  user: { id: string; name: string; email: string };
  mustChangePassword?: boolean;
  mustSetUpMfa?: boolean;
  platform: { role: "super_admin" | "admin"; areas: string[] } | null;
};
const state = vi.hoisted(() => ({
  enabled: true,
  surface: "console" as "console" | "garage" | "all",
  ctx: null as Ctx | null,
  limited: false,
  events: [] as { event: string; detail?: Record<string, unknown> }[],
}));

vi.mock("@bms-carvolf/core/env", () => ({ consoleApiEnabled: () => state.enabled }));
vi.mock("@bms-carvolf/core/server/surface", () => ({ currentSurface: () => state.surface, withRequestSurface: (_request: Request, run: () => Promise<Response>) => run() }));
vi.mock("@bms-carvolf/core/server/rate-limit", () => ({
  limitByUser: async () => (state.limited ? { allowed: false, retryAfter: 30 } : { allowed: true }),
  RATE_LIMITS: { consoleApiUser: {} },
}));
vi.mock("@bms-carvolf/core/server/auth/security-events", () => ({
  withAuditClient: (_client: string, run: () => Promise<unknown>) => run(),
  recordSecurityEventSafely: async (e: { event: string; detail?: Record<string, unknown> }) => void state.events.push(e),
}));
vi.mock("@bms-carvolf/core/server/auth/session", () => {
  class ForbiddenError extends Error {}
  return {
    ForbiddenError,
    getContext: async () => state.ctx,
    // As in session.ts: the area, then Super Admin.
    assertPlatform: async (area?: string, opts: { superAdmin?: boolean } = {}) => {
      const ctx = state.ctx;
      if (!ctx?.platform) throw new ForbiddenError();
      if (area && !ctx.platform.areas.includes(area)) throw new ForbiddenError();
      if (opts.superAdmin && ctx.platform.role !== "super_admin") throw new ForbiddenError("Only a Super Admin can do that.");
      return ctx;
    },
  };
});
vi.mock("@bms-carvolf/core/server/observability/logger", () => ({ log: { info: () => undefined, error: () => undefined } }));
vi.mock("@sentry/nextjs", () => ({ captureException: () => undefined }));

const { consoleRoute, routePattern } = await import("@bms-carvolf/core/server/api/console-handler");
const { ok } = await import("@bms-carvolf/core/server/api/handler");

const ID = "0190a3f0-0000-7000-8000-000000000001";
const bearer = { authorization: "Bearer t.s" };
const route = { params: Promise.resolve({}) };
const admin = (areas: string[], role: "super_admin" | "admin" = "admin"): Ctx => ({ user: { id: "u1", name: "Asha Rao", email: "asha@example.test" }, platform: { role, areas } });

const garagesRead = consoleRoute({ area: "garages" }, async () => ok({ fine: true }));
const garagesSearch = consoleRoute({ area: "garages", read: true }, async () => ok({ items: [] }));
const superOnly = consoleRoute({ area: "garages", superAdmin: true }, async () => ok(null, { message: "Saved." }));
const anyAdmin = consoleRoute({ area: null }, async () => ok({ me: true }));

const call = (handler: typeof garagesRead, init: { method?: string; headers?: Record<string, string>; path?: string } = {}) =>
  handler(new Request(`http://localhost/api/console/v1${init.path ?? "/garages"}`, { method: init.method ?? "GET", headers: init.headers ?? bearer }), route);
const codeOf = async (res: Response) => ((await res.json()) as { error?: { code: string } }).error?.code;

beforeEach(() => {
  state.enabled = true;
  state.surface = "console";
  state.ctx = admin(["garages"]);
  state.limited = false;
  state.events = [];
});

describe("console API wrapper", () => {
  it("doesn't exist while switched off, or on the garage app", async () => {
    state.enabled = false;
    expect((await call(garagesRead)).status).toBe(404);
    state.enabled = true;
    state.surface = "garage";
    expect((await call(garagesRead)).status).toBe(404);
    state.surface = "all";
    expect((await call(garagesRead)).status).toBe(200);
  });

  it("needs a bearer token: a cookie alone is refused", async () => {
    const res = await call(garagesRead, { headers: { cookie: "cvbms-console.session_token=abc" } });
    expect(res.status).toBe(401);
    expect(await codeOf(res)).toBe("unauthenticated");
  });

  it("refuses an expired or revoked session", async () => {
    state.ctx = null;
    expect((await call(garagesRead)).status).toBe(401);
  });

  it("sends temporary passwords and missing two-step sign-in to the web", async () => {
    state.ctx = { ...admin(["garages"]), mustChangePassword: true };
    expect(await codeOf(await call(garagesRead))).toBe("password_change_required");
    state.ctx = { ...admin(["garages"]), mustSetUpMfa: true };
    expect(await codeOf(await call(garagesRead))).toBe("mfa_setup_required");
  });

  it("refuses garage staff who aren't console admins, even on routes for any admin", async () => {
    state.ctx = { user: { id: "u2", name: "Staff", email: "staff@example.test" }, platform: null };
    const res = await call(anyAdmin, { path: "/me" });
    expect(res.status).toBe(403);
    expect(await codeOf(res)).toBe("forbidden");
  });

  it("checks the route's area before the handler: an Admin without it is refused", async () => {
    state.ctx = admin(["plans"]);
    expect((await call(garagesRead)).status).toBe(403);
    expect((await call(anyAdmin, { path: "/me" })).status).toBe(200);
    state.ctx = admin([]);
    expect((await call(garagesRead)).status).toBe(403);
  });

  it("keeps Super Admin routes from Admins with the area", async () => {
    expect((await call(superOnly, { method: "POST" })).status).toBe(403);
    state.ctx = admin(["garages"], "super_admin");
    expect((await call(superOnly, { method: "POST" })).status).toBe(200);
  });

  it("rate-limits per person", async () => {
    state.limited = true;
    const res = await call(garagesRead);
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("30");
  });

  it("answers no-store", async () => {
    expect((await call(garagesRead)).headers.get("cache-control")).toBe("private, no-store");
    expect((await call(garagesRead, { headers: {} })).headers.get("cache-control")).toBe("private, no-store");
  });

  it("records each write as console_api_write with the route pattern, never for reads or searches", async () => {
    state.ctx = admin(["garages"], "super_admin");
    await call(garagesRead);
    await call(garagesSearch, { method: "POST", path: "/garages/search" });
    expect(state.events).toEqual([]);
    await call(superOnly, { method: "POST", path: `/garages/${ID}/status` });
    expect(state.events).toEqual([{ event: "console_api_write", userId: "u1", headers: expect.anything(), detail: { method: "POST", route: "/garages/[id]/status", status: 200, entityId: ID } }]);
  });

  it("records refused writes too, with their status", async () => {
    state.ctx = admin(["garages"], "super_admin");
    const failing = consoleRoute({ area: "garages" }, async () => {
      throw new Error("boom");
    });
    const res = await call(failing, { method: "PATCH", path: `/garages/${ID}` });
    expect(res.status).toBe(500);
    expect(state.events[0]?.detail).toMatchObject({ method: "PATCH", status: 500 });
  });
});

describe("routePattern", () => {
  it("replaces ids and drops the prefix", () => {
    expect(routePattern(`/api/console/v1/garages/${ID}/members/${ID}`)).toBe("/garages/[id]/members/[id]");
    expect(routePattern("/api/console/v1/garages/search")).toBe("/garages/search");
  });
});
