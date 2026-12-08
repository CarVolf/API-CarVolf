import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { account, rateLimit, session, twoFactor, user, verification } from "./schema/auth";

/*
 * Schema probe for /api/health. Selects every column this build's schema declares on the
 * sign-in tables, with LIMIT 0: Postgres plans the query (so a missing column or table fails) but
 * reads no rows. These are the tables Better Auth selects whole on every request, so a column
 * missing here takes every signed-in page down (8 Dec 2026: session.device_id). Needs only SELECT,
 * which the runtime role has; it never touches the drizzle schema.
 */

const AUTH_TABLES = [user, session, account, verification, twoFactor, rateLimit] as const;

export type SchemaProbe = "ok" | "mismatch";

// Postgres: undefined_column, undefined_table.
const SCHEMA_ERRORS = new Set(["42703", "42P01"]);

/** The Postgres SQLSTATE of an error, looking through Drizzle's "Failed query" wrapper. */
export function pgErrorCode(err: unknown): string | undefined {
  for (let e: unknown = err, depth = 0; e && typeof e === "object" && depth < 5; e = (e as { cause?: unknown }).cause, depth++) {
    const code = (e as { code?: unknown }).code;
    if (typeof code === "string" && /^[0-9A-Z]{5}$/.test(code)) return code;
  }
  return undefined;
}

/**
 * "ok" when every auth table has every declared column; "mismatch" when one is missing (the code is
 * ahead of the database). Any other failure (connection, timeout) is rethrown for the caller.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- any Drizzle Postgres client
export async function probeAuthSchema(db: PgDatabase<PgQueryResultHKT, any>): Promise<SchemaProbe> {
  try {
    for (const table of AUTH_TABLES) await db.select().from(table).limit(0);
    return "ok";
  } catch (err) {
    if (SCHEMA_ERRORS.has(pgErrorCode(err) ?? "")) return "mismatch";
    throw err;
  }
}
