import { connection } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/server/db";
import { log } from "@/server/observability/logger";
import { version as packageVersion } from "../../../../package.json";

/**
 * GET /api/health: liveness plus a database round trip, for uptime checks and load balancers.
 * Public (excluded from the auth proxy) and never cached. Returns no configuration, hostnames
 * or error details; failures go to the server log.
 */

const DB_TIMEOUT_MS = 2000;
// Deployed commit: Vercel (production) or Netlify (pre-production), else the package version.
const version = (process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.COMMIT_REF)?.slice(0, 7) ?? packageVersion;

async function checkDb(): Promise<"ok" | "down"> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      db.execute(sql`select 1`),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`timed out after ${DB_TIMEOUT_MS} ms`)), DB_TIMEOUT_MS);
      }),
    ]);
    return "ok";
  } catch (err) {
    log.error("health.db_down", { error: err instanceof Error ? err.message : String(err) });
    return "down";
  } finally {
    clearTimeout(timer);
  }
}

export async function GET() {
  await connection();
  const dbStatus = await checkDb();
  const ok = dbStatus === "ok";
  return Response.json(
    { status: ok ? "ok" : "degraded", db: dbStatus, version },
    { status: ok ? 200 : 503, headers: { "cache-control": "no-store" } },
  );
}
