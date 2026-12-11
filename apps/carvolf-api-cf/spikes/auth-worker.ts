/*
 * Phase 0, spike 2 (ADR 0002 §6): Better Auth on D1 with the options that matter for the API:
 * email + password, database sessions with the `app` field, user.phone, database rate limits,
 * bearer({ requireSignature: true }) and twoFactor. Mirrors packages/core/src/server/auth/auth.ts
 * without its Next.js and pg parts. Not part of the API; test/spikes.test.ts drives it.
 *
 * POST /setup            SQL statements to run in one batch
 * ANY  /api/auth/*       Better Auth
 */
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { bearer, twoFactor } from "better-auth/plugins";
import { drizzle } from "drizzle-orm/d1";
import * as schema from "../src/db/schema";

type Env = { DB: D1Database };

function auth(env: Env) {
  const db = drizzle(env.DB, { schema, casing: "snake_case" });
  return betterAuth({
    baseURL: "http://localhost",
    // Spike-only fixed secret; real secrets come from Worker secrets, set by a person.
    secret: "spike-secret-not-for-production-0123456789abcdef",
    database: drizzleAdapter(db, { provider: "sqlite", schema }),
    emailAndPassword: { enabled: true, minPasswordLength: 8, requireEmailVerification: false },
    session: { additionalFields: { app: { type: "string", required: false, input: false } } },
    databaseHooks: { session: { create: { before: async (session) => ({ data: { ...session, app: "garage" } }) } } },
    user: { additionalFields: { phone: { type: "string", required: false } } },
    rateLimit: { enabled: true, storage: "database", modelName: "rateLimit", window: 60, max: 100, customRules: { "/sign-in/email": { window: 60, max: 5 } } },
    advanced: { ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] } },
    plugins: [twoFactor({ issuer: "CarVolf Garage" }), bearer({ requireSignature: true })],
  });
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === "/setup") {
      const stmts = (await req.json()) as { sql: string; params?: unknown[] }[];
      await env.DB.batch(stmts.map((s) => env.DB.prepare(s.sql).bind(...(s.params ?? []))));
      return Response.json({ ok: true });
    }
    if (url.pathname.startsWith("/api/auth/")) {
      try {
        return await auth(env).handler(req);
      } catch (err) {
        return Response.json({ spikeError: (err as Error).message }, { status: 500 });
      }
    }
    return new Response("not found", { status: 404 });
  },
};
