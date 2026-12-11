import "server-only";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { env } from "../../env";
import { lazyObject } from "../../lib/lazy";
import * as schema from "@bms-carvolf/database/schema";
import { assertNotInUnit } from "./unit-of-work";

// Reuse the pool across hot reloads in dev to avoid exhausting connections.
const globalForDb = globalThis as unknown as { pool?: Pool };

/**
 * Neon's URL says sslmode=require, which pg already treats as verify-full (encrypted, with
 * Neon's certificate checked) but warns will mean less in pg 9. Say verify-full outright: same
 * security today, no warning, and no silent downgrade when pg is upgraded.
 */
export function strictSsl(url: string): string {
  return url.replace(/([?&]sslmode=)(prefer|require|verify-ca)(?=&|$)/i, "$1verify-full");
}

function createDb() {
  // Idle connections close after 10 s so serverless instances don't hold Neon connections open.
  const pool =
    globalForDb.pool ??
    new Pool({ connectionString: strictSsl(env.DATABASE_APP_URL ?? env.DATABASE_URL), max: env.DB_POOL_MAX, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 10_000 });
  if (env.NODE_ENV !== "production") globalForDb.pool = pool;
  const database = drizzle(pool, { schema, casing: "snake_case" });
  // A transaction opened inside a unit of work would use a second connection, which can wait on a
  // lock the unit holds while the unit waits on it: a hang Postgres can't detect (unit-of-work.ts).
  const transaction = database.transaction.bind(database);
  database.transaction = ((...args: Parameters<typeof transaction>) => {
    assertNotInUnit("db.transaction()");
    return transaction(...args);
  }) as typeof database.transaction;
  return database;
}

export type Db = ReturnType<typeof createDb>;

/** Created on first query, not at import, so `next build` needs no DATABASE_URL (see src/lib/lazy.ts). */
export const db: Db = lazyObject(createDb);
