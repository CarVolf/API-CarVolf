import { Hono } from "hono";
import { sql } from "drizzle-orm";
import { db } from "./db/client";
import type { Env } from "./env";
import { fail } from "./http";
import { reference } from "./routes/reference";

/*
 * CarVolf API on Cloudflare Workers + D1. Same conventions as /api/v1 in apps/carvolf-api
 * (docs/architecture/mobile-api-v1.md §4): JSON envelopes, error codes, no-store caching.
 *
 * Routes so far need no login: health, and public platform reference data (routes/reference.ts).
 * Every route that reads or writes garage data needs auth (sessions/bearer) and garageId scoping
 * first; don't add one without them.
 */
const app = new Hono<{ Bindings: Env }>();

app.use("*", async (c, next) => {
  const requestId = c.req.header("x-request-id") ?? crypto.randomUUID();
  await next();
  c.header("Cache-Control", "private, no-store");
  c.header("X-Request-Id", requestId);
});

/** Liveness plus a D1 round trip and the applied migration count. */
app.get("/api/health", async (c) => {
  const started = Date.now();
  const d = db(c.env.DB);
  await d.run(sql`select 1`);
  const migrations = await c.env.DB.prepare("select count(*) as n from d1_migrations")
    .first<{ n: number }>()
    .catch(() => null);
  return c.json({
    data: { status: "ok", env: c.env.APP_ENV, database: { latencyMs: Date.now() - started, migrations: migrations?.n ?? null } },
  });
});

app.route("/api/v1", reference);

app.notFound((c) => fail(c, 404, "not_found", "Not found."));

app.onError((err, c) => {
  console.error(JSON.stringify({ level: "error", path: c.req.path, message: err.message, stack: err.stack }));
  return fail(c, 500, "internal", "Something went wrong.");
});

export default app;
