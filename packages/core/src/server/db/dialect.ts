import { sql, type SQL, type SQLWrapper } from "drizzle-orm";

/*
 * SQL that differs between Postgres (production today) and D1/SQLite (ADR 0002 §5). Business code
 * writes `dialect().now()` instead of `sql\`now()\``, so one query text runs on both. Postgres is the
 * default; the D1 Worker calls useDialect(sqliteDialect) once at startup.
 *
 * Only what phase 2's first features need is here (stock, numbering, notifications). Add a helper
 * when a converted function needs one, with a case in both parity tests:
 * apps/garage/tests/integration/dialect.test.ts (Postgres) and
 * apps/api-carvolf-edge/test/d1.test.ts (D1).
 *
 * No "server-only" import: this file is plain SQL builders, and the D1 tests import it.
 *
 * Storage differences the helpers hide:
 * - instants: Postgres timestamptz; D1 epoch milliseconds (INTEGER)
 * - quantities: Postgres numeric(14,3) decimals; D1 INTEGER thousandths. Raw SQL arithmetic on a
 *   quantity column means different things (`on_hand + 1.5` vs `on_hand + 1500`), so quantity
 *   literals in raw SQL go through qty().
 * - aggregates: both return JSON (json_agg / json_group_array), decoded to JS by mapWith.
 */

/** IST is a fixed +05:30 with no daylight saving, so a constant offset is exact. */
const IST_OFFSET_MINUTES = 330;

export interface Dialect {
  readonly name: "postgres" | "sqlite";
  /** The current instant, in the storage form of a timestamp column. */
  now(): SQL;
  /** A JS Date as an instant in the storage form of a timestamp column. */
  instant(at: Date): SQL;
  /** The garage-local (IST) calendar day of an instant, as "YYYY-MM-DD". */
  istDate(instant: SQLWrapper): SQL<string>;
  /** A quantity literal ("1.5") in the storage form of a qty() column. */
  qty(value: string): SQL;
  /** Case-insensitive "contains". ASCII only on D1 (SQLite's LIKE folds ASCII case only). */
  containsText(column: SQLWrapper, text: string): SQL;
  /** The larger of two values (Postgres greatest, SQLite two-argument max). */
  greatest(a: SQLWrapper | number, b: SQLWrapper | number): SQL;
  /** Aggregate values into a JS array ([] when there are no rows). */
  jsonArrayAgg<T = unknown>(expr: SQLWrapper): SQL<T[]>;
  /** Build a JSON object from key/value pairs, read back as a JS object. */
  jsonObject<T = Record<string, unknown>>(pairs: Record<string, SQLWrapper>): SQL<T>;
}

const escapeLike = (text: string) => text.replace(/[\\%_]/g, (c) => `\\${c}`);

/** JSON from the driver: node-postgres parses json, D1 returns text. */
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

export const sqliteDialect: Dialect = {
  name: "sqlite",
  now: () => sql`(cast(unixepoch('subsec') * 1000 as integer))`,
  instant: (at) => sql`${at.getTime()}`,
  istDate: (instant) => sql<string>`strftime('%Y-%m-%d', (${instant}) / 1000, 'unixepoch', ${`+${IST_OFFSET_MINUTES} minutes`})`,
  qty: (value) => {
    const m = /^(-?)(\d+)(?:\.(\d{1,3}))?$/.exec(value.trim());
    if (!m) throw new RangeError(`Not a quantity: ${value}`);
    const milli = Number(m[2]) * 1000 + Number((m[3] ?? "").padEnd(3, "0"));
    return sql`${m[1] ? -milli : milli}`;
  },
  containsText: (column, text) => sql`${column} like ${`%${escapeLike(text)}%`} escape '\\'`,
  greatest: (a, b) => sql`max(${a}, ${b})`,
  jsonArrayAgg: <T>(expr: SQLWrapper) => sql<T[]>`coalesce(json_group_array(${expr}), '[]')`.mapWith(parseJson),
  jsonObject: <T>(pairs: Record<string, SQLWrapper>) => sql<T>`json_object(${pairsSql(pairs, (k, v) => sql`${k}, ${v}`)})`.mapWith(parseJson),
};

let current: Dialect = postgresDialect;

/** The dialect of the database this process talks to. */
export function dialect(): Dialect {
  return current;
}

/** Called once at startup by the D1 Worker. Postgres apps never call it. */
export function useDialect(d: Dialect) {
  current = d;
}
