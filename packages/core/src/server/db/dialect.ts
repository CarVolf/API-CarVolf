import { sql, type SQL, type SQLWrapper } from "drizzle-orm";

/*
 * Postgres SQL helpers. Business code writes `dialect().now()` instead of `sql\`now()\`` so the
 * date, quantity and JSON handling below lives in one place.
 *
 * Add a helper when a function needs one, with a case in
 * apps/garage/tests/integration/dialect.test.ts.
 *
 * No "server-only" import: this file is plain SQL builders, and tests import it.
 *
 * Aggregates return JSON (json_agg / json_build_object), decoded to JS by mapWith.
 */

export interface Dialect {
  readonly name: "postgres";
  /** The current instant, in the storage form of a timestamp column. */
  now(): SQL;
  /** A JS Date as an instant in the storage form of a timestamp column. */
  instant(at: Date): SQL;
  /** The garage-local (IST) calendar day of an instant, as "YYYY-MM-DD". */
  istDate(instant: SQLWrapper): SQL<string>;
  /** A quantity literal ("1.5") in the storage form of a qty() column. */
  qty(value: string): SQL;
  /** Case-insensitive "contains". */
  containsText(column: SQLWrapper, text: string): SQL;
  /** The larger of two values (Postgres greatest). */
  greatest(a: SQLWrapper | number, b: SQLWrapper | number): SQL;
  /** Aggregate values into a JS array ([] when there are no rows). */
  jsonArrayAgg<T = unknown>(expr: SQLWrapper): SQL<T[]>;
  /** Build a JSON object from key/value pairs, read back as a JS object. */
  jsonObject<T = Record<string, unknown>>(pairs: Record<string, SQLWrapper>): SQL<T>;
}

const escapeLike = (text: string) => text.replace(/[\\%_]/g, (c) => `\\${c}`);

/** JSON from the driver: node-postgres parses json, but a json value may still arrive as text. */
const parseJson = (v: unknown) => (typeof v === "string" ? JSON.parse(v) : v);

function pairsSql(pairs: Record<string, SQLWrapper>, join: (k: string, v: SQLWrapper) => SQL) {
  return sql.join(
    Object.entries(pairs).map(([k, v]) => join(k, v)),
    sql`, `,
  );
}

export const postgresDialect: Dialect = {
  name: "postgres",
  now: () => sql`now()`,
  instant: (at) => sql`${at.toISOString()}::timestamptz`,
  istDate: (instant) => sql<string>`to_char((${instant}) at time zone 'Asia/Kolkata', 'YYYY-MM-DD')`,
  qty: (value) => sql`${value}::numeric`,
  containsText: (column, text) => sql`${column} ilike ${`%${escapeLike(text)}%`}`,
  greatest: (a, b) => sql`greatest(${a}, ${b})`,
  jsonArrayAgg: <T>(expr: SQLWrapper) => sql<T[]>`coalesce(json_agg(${expr}), '[]'::json)`.mapWith(parseJson),
  jsonObject: <T>(pairs: Record<string, SQLWrapper>) => sql<T>`json_build_object(${pairsSql(pairs, (k, v) => sql`${k}::text, ${v}`)})`.mapWith(parseJson),
};

/** The dialect of the database this process talks to. */
export function dialect(): Dialect {
  return postgresDialect;
}
