import { writeFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import pg from "pg";

/*
 * Performance runner (Phase 8). Not part of the normal suite: it runs only when PERF_DATABASE_URL
 * points at a database filled by scripts/perf-seed.ts, and DATABASE_URL must equal it (the app's
 * pool is what the query functions use). It calls the real query functions with realistic
 * parameters, captures every SQL statement they send, then runs EXPLAIN (ANALYZE, BUFFERS) on each
 * inside a rolled-back transaction and ranks them by execution time.
 *
 *   PERF_DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5435/postgres \
 *   DATABASE_URL=$PERF_DATABASE_URL BETTER_AUTH_SECRET=... BETTER_AUTH_URL=http://localhost:3000 \
 *   PERF_OUT=.data/perf/before npx vitest run tests/integration/perf-explain.test.ts
 *
 * Writes <PERF_OUT>.json (ranked statements) and <PERF_OUT>.plans.txt (text plans of the top 25).
 */

const url = process.env.PERF_DATABASE_URL;
const OUT = process.env.PERF_OUT ?? ".data/perf/run";
const GARAGE_CODE = process.env.PERF_GARAGE ?? "PERF01";

const state = vi.hoisted(() => ({
  user: null as null | { id: string; name: string; email: string },
  cookies: {} as Record<string, string>,
  ctx: null as unknown,
}));

vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: (name: string) => (state.cookies[name] ? { name, value: state.cookies[name] } : undefined) }),
}));
vi.mock("next/cache", () => ({ cacheLife: () => undefined, cacheTag: () => undefined, updateTag: () => undefined, revalidateTag: () => undefined }));
// A real, app-tagged session row: getContext reads it on every request (session-policy.ts).
vi.mock("@bms-carvolf/core/server/auth/auth", async () => {
  const { db } = await import("@bms-carvolf/core/server/db");
  const s = await import("@bms-carvolf/database/schema");
  const { sessionPolicy } = await import("@bms-carvolf/authorization/session-policy");
  const { appSurface } = await import("@bms-carvolf/authorization/surface");
  return {
    auth: {
      api: {
        getSession: async () => {
          if (!state.user) return null;
          const id = `perf-${state.user.id}`;
          await db.insert(s.session).values({ id, token: id, userId: state.user.id, app: sessionPolicy(appSurface()).app, expiresAt: new Date(Date.now() + 3_600_000) }).onConflictDoNothing();
          return { user: state.user, session: { id } };
        },
      },
    },
  };
});
// Page guards return the context resolved once by the real getContext; getContext itself stays real.
vi.mock("@bms-carvolf/core/server/auth/session", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@bms-carvolf/core/server/auth/session")>();
  const ctx = async () => state.ctx;
  return { ...actual, requireModule: ctx, requireGarage: ctx, assertCan: ctx, assertGarage: ctx, requireUser: ctx, requirePlatform: ctx, assertPlatform: ctx };
});

type Captured = { text: string; values: unknown[] };
type StatementResult = { fn: string; idx: number; text: string; execMs: number; planMs: number; sharedHit: number; sharedRead: number; rows: number };

let capture: Captured[] | null = null;
const originalQuery = pg.Client.prototype.query;

describe.skipIf(!url)("performance: heaviest queries (perf DB only)", () => {
  const raw = new pg.Client({ connectionString: url });
  const fnTimings: { fn: string; medianMs: number; statements: number }[] = [];
  const statements: StatementResult[] = [];
  const plans: Record<string, string> = {};

  beforeAll(async () => {
    if (process.env.DATABASE_URL !== url) throw new Error("Set DATABASE_URL to PERF_DATABASE_URL so the app pool measures the perf database.");
    if (new URL(url!).port === "6006") throw new Error("Refusing to profile the development database.");
    await raw.connect();
    // Record what the app's pool sends; the raw client used for EXPLAIN is excluded.
    pg.Client.prototype.query = function (this: pg.Client, config: unknown, values?: unknown, cb?: unknown) {
      if (capture && this !== raw) {
        const text = typeof config === "string" ? config : (config as { text?: string })?.text;
        const vals = (typeof config === "object" && config && "values" in config ? (config as { values: unknown[] }).values : values) as unknown[];
        if (text && !/^(begin|commit|rollback|savepoint|release)/i.test(text.trim())) capture.push({ text, values: Array.isArray(vals) ? vals : [] });
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return (originalQuery as any).call(this, config, values, cb);
    } as typeof pg.Client.prototype.query;
  });

  afterAll(async () => {
    pg.Client.prototype.query = originalQuery;
    await raw.end();
  });

  async function profile(fn: string, call: () => Promise<unknown>) {
    await call(); // warm-up (plan caches, buffers)
    const times: number[] = [];
    let captured: Captured[] = [];
    for (let i = 0; i < 5; i++) {
      capture = [];
      const t = performance.now();
      await call();
      times.push(performance.now() - t);
      captured = capture;
      capture = null;
    }
    times.sort((a, b) => a - b);
    fnTimings.push({ fn, medianMs: round(times[2]!), statements: captured.length });
    for (const [idx, c] of captured.entries()) {
      const exec: { execMs: number; planMs: number; hit: number; read: number; rows: number }[] = [];
      for (let i = 0; i < 3; i++) {
        await raw.query("begin");
        try {
          const res = await raw.query(`explain (analyze, buffers, format json) ${c.text}`, c.values);
          const top = (res.rows[0]["QUERY PLAN"] as { "Execution Time": number; "Planning Time": number; Plan: Record<string, number> }[])[0]!;
          exec.push({ execMs: top["Execution Time"], planMs: top["Planning Time"], hit: top.Plan["Shared Hit Blocks"] ?? 0, read: top.Plan["Shared Read Blocks"] ?? 0, rows: top.Plan["Actual Rows"] ?? 0 });
        } finally {
          await raw.query("rollback");
        }
      }
      exec.sort((a, b) => a.execMs - b.execMs);
      const m = exec[1]!;
      statements.push({ fn, idx, text: c.text, execMs: round(m.execMs), planMs: round(m.planMs), sharedHit: m.hit, sharedRead: m.read, rows: m.rows });
      await raw.query("begin");
      try {
        const res = await raw.query(`explain (analyze, buffers) ${c.text}`, c.values);
        plans[`${fn}#${idx}`] = res.rows.map((r) => r["QUERY PLAN"]).join("\n");
      } finally {
        await raw.query("rollback");
      }
    }
  }

  it("profiles the list, stats, dashboard and per-request reads", { timeout: 1_800_000 }, async () => {
    const { rows: [g] } = await raw.query("select id from garage where code = $1", [GARAGE_CODE]);
    expect(g, `run scripts/perf-seed.ts first (garage ${GARAGE_CODE})`).toBeTruthy();
    const garageId = g.id as string;
    const { rows: [admin] } = await raw.query(
      `select u.id, u.name, u.email from staff s join role r on r.id = s.role_id join "user" u on u.id = s.user_id where s.garage_id = $1 and r.key = 'garage_admin' limit 1`,
      [garageId],
    );
    const { rows: [advisor] } = await raw.query(
      `select u.id, u.name, u.email from staff s join role r on r.id = s.role_id join "user" u on u.id = s.user_id where s.garage_id = $1 and r.key = 'service_advisor' order by s.employee_code limit 1`,
      [garageId],
    );
    const { rows: [b1] } = await raw.query("select id from branch where garage_id = $1 and code = 'B1'", [garageId]);

    const session = await import("@bms-carvolf/core/server/auth/session");
    state.user = admin;
    state.cookies = { cv_garage: garageId, cv_branch: b1.id };
    const ctx = (await session.getContext())!;
    expect(ctx.garage?.id).toBe(garageId);
    state.ctx = ctx;
    const branchId = ctx.branch!.id;
    const page = { page: 1, size: 25 };
    const { todayIST } = await import("@bms-carvolf/core/features/invoices/billing");
    const today = todayIST();
    const scope = { garageId, branchIds: ctx.branches.map((b) => b.id) };
    const { overviewRange } = await import("@bms-carvolf/core/features/overview/periods");
    const range = overviewRange("month", today);

    // Per request / per header render
    await profile("getContext (admin)", () => session.getContext());
    await profile("getContext (advisor)", async () => {
      state.user = advisor;
      try {
        return await session.getContext();
      } finally {
        state.user = admin;
      }
    });
    const bell = await import("@bms-carvolf/core/features/notifications/bell");
    await profile("bell summary (unread count)", () => bell.bellSummary(ctx as never));
    await profile("bell feed (feed + alerts)", () => bell.bellFeed(ctx as never));
    const alerts = await import("@bms-carvolf/core/features/notifications/alerts");
    await profile("business alerts", () => alerts.loadBusinessAlerts({ garageId, branchId, access: ctx.access! }));
    const { notify } = await import("@bms-carvolf/core/features/notifications/notify");
    const { db } = await import("@bms-carvolf/core/server/db");
    await profile("notify recipients (+insert, rolled back)", () =>
      db
        .transaction(async (tx) => {
          await notify(tx, { user: { id: advisor.id }, garage: { id: garageId } }, { event: "vehicle_checked_in", title: "Perf", module: "check_in", branchId });
          tx.rollback();
        })
        .catch(() => undefined),
    );

    // Dashboard
    const ov = await import("@bms-carvolf/core/features/overview/queries");
    await profile("overview headline", () => ov.headline(scope, range, today));
    await profile("overview revenue series", () => ov.revenueSeries(scope, today));
    await profile("overview pending queue", () => ov.pendingQueue(scope, today));
    await profile("overview recent activity", () => ov.recentActivity(garageId));
    await profile("overview engineer performance", () => ov.engineerPerformance(scope, range));

    // Billing
    const pay = await import("@bms-carvolf/core/features/payments/queries");
    await profile("payments collections (month)", () => pay.collectionsOverview("month"));
    await profile("payments collections (fy)", () => pay.collectionsOverview("fy"));
    await profile("payments outstanding + ageing", () => pay.listOutstanding(page));
    const inv = await import("@bms-carvolf/core/features/invoices/queries");
    await profile("invoices list", () => inv.listInvoices(page));
    await profile("invoices list (search name)", () => inv.listInvoices({ ...page, q: "Sharma" }));
    await profile("invoices stats", () => inv.invoiceStats());

    // Service journey
    const ci = await import("@bms-carvolf/core/features/check-in/queries");
    await profile("check-in list", () => ci.listCheckIns(garageId, branchId, page, "all"));
    await profile("check-in list (search)", () => ci.listCheckIns(garageId, branchId, { ...page, q: "Sharma" }, "all"));
    await profile("check-in stats", () => ci.checkInStats(garageId, branchId));
    await profile("check-in vehicle search", () => ci.searchVehicles(garageId, "1234"));
    const ins = await import("@bms-carvolf/core/features/inspections/queries");
    await profile("inspections list", () => ins.listInspections(garageId, branchId, page));
    await profile("inspections stats", () => ins.inspectionStats(garageId, branchId));
    const est = await import("@bms-carvolf/core/features/estimates/queries");
    await profile("estimates list", () => est.listEstimates(page));
    await profile("estimates stats", () => est.estimateStats());
    const js = await import("@bms-carvolf/core/features/job-sheets/queries");
    await profile("job cards list (all)", () => js.listJobSheets(page, { tab: "all" }));
    await profile("job cards list (in progress)", () => js.listJobSheets(page, { tab: "in_progress" }));
    await profile("job cards stats", () => js.jobSheetStats());
    const qc = await import("@bms-carvolf/core/features/qc/queries");
    await profile("qc queue", () => qc.qcQueue());
    await profile("qc stats", () => qc.qcStats());
    await profile("qc history", () => qc.qcHistory(page));
    const dl = await import("@bms-carvolf/core/features/delivery/queries");
    await profile("delivery list (ready)", () => dl.listDeliveries(ctx as never, page, "ready"));
    await profile("delivery list (all)", () => dl.listDeliveries(ctx as never, page, "all"));
    const cm = await import("@bms-carvolf/core/features/completed/queries");
    const year = Number(today.slice(0, 4));
    await profile("completed list", () => cm.listCompleted(garageId, branchId, { year }, page));
    await profile("completed stats", () => cm.completedStats(garageId, branchId, { year }));
    await profile("completed stats (all years)", () => cm.completedStats(garageId, branchId, { year: null }));
    await profile("completed filter options", () => cm.completedFilterOptions(garageId, branchId, year));
    const rwr = await import("@bms-carvolf/core/features/rwr/queries");
    await profile("rwr stats (30d)", () => rwr.rwrStats(garageId, branchId, "30"));
    await profile("rwr stats (all)", () => rwr.rwrStats(garageId, branchId, "all"));
    await profile("rwr list", () => rwr.listRwrCases(garageId, branchId, { period: "all", tab: "all" }, page));

    // Inventory, CRM, console
    const parts = await import("@bms-carvolf/core/features/inventory/parts/queries");
    await profile("inventory parts list", () => parts.listParts(page));
    const { rows: [busyPart] } = await raw.query("select part_id from stock_movement where garage_id = $1 group by part_id order by count(*) desc limit 1", [garageId]);
    await profile("inventory stock card (part detail)", () => parts.getPart(busyPart.part_id));
    const cu = await import("@bms-carvolf/core/features/customers/queries");
    await profile("customers list", () => cu.listCustomers(page));
    await profile("customers list (search)", () => cu.listCustomers({ ...page, q: "Sharma" }));
    await profile("customers list (sort by visit)", () => cu.listCustomers({ ...page, sort: { field: "visit", dir: "desc" } }));
    await profile("customers stats", () => cu.customerStats());
    const vh = await import("@bms-carvolf/core/features/vehicles/queries");
    await profile("vehicles list", () => vh.listVehicles(page));
    await profile("vehicles stats", () => vh.vehicleStats());
    const pgq = await import("@bms-carvolf/core/features/platform/garages/queries");
    await profile("console garages list", () => pgq.listGarages(page, {} as never));
    await profile("console garage stats", () => pgq.garageStats());

    statements.sort((a, b) => b.execMs - a.execMs);
    fnTimings.sort((a, b) => b.medianMs - a.medianMs);
    writeFileSync(`${OUT}.json`, JSON.stringify({ at: new Date().toISOString(), garage: GARAGE_CODE, functions: fnTimings, statements }, null, 2));
    writeFileSync(
      `${OUT}.plans.txt`,
      statements
        .slice(0, 25)
        .map((s) => `=== ${s.fn} #${s.idx} — ${s.execMs} ms\n${s.text}\n\n${plans[`${s.fn}#${s.idx}`]}\n`)
        .join("\n"),
    );
    console.table(fnTimings.slice(0, 30));
    console.table(statements.slice(0, 20).map((s) => ({ fn: s.fn, idx: s.idx, execMs: s.execMs, planMs: s.planMs, hit: s.sharedHit, read: s.sharedRead })));
  });
});

const round = (n: number) => Math.round(n * 100) / 100;
