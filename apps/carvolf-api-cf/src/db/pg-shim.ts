/*
 * The drizzle-orm/pg-core names the Postgres schema (packages/database/src/schema) uses, mapped
 * onto D1 (SQLite) column types. scripts/sync-schema.mjs copies that schema into src/db/schema and
 * points its imports here, so the Postgres files stay the one source of truth.
 *
 * Type mapping (Postgres → D1):
 *   uuid, text, date      → TEXT (dates stay "YYYY-MM-DD" strings, as pg date's default mode)
 *   timestamp(tz)          → INTEGER, epoch milliseconds, read as Date
 *   boolean                → INTEGER 0/1, read as boolean
 *   jsonb, text[]          → TEXT holding JSON
 *   smallint/integer/bigint→ INTEGER (money in paise fits easily in 2^53)
 *   numeric(p, s)          → NUMERIC, read as string (same as pg); precision is not enforced
 *   bytea                  → BLOB
 *   pgEnum                 → TEXT; values are checked by Drizzle's types, not by the database
 */
import { sql } from "drizzle-orm";
import {
  blob,
  integer as sqliteInteger,
  numeric as sqliteNumeric,
  sqliteTable,
  text as sqliteText,
  type AnySQLiteColumn,
} from "drizzle-orm/sqlite-core";

export { check, index, primaryKey, uniqueIndex } from "drizzle-orm/sqlite-core";
export type AnyPgColumn = AnySQLiteColumn;

export const pgTable = sqliteTable;

/** SQL default for "now" in epoch milliseconds (what .defaultNow() becomes). */
export const NOW_MS = sql`(cast(unixepoch('subsec') * 1000 as integer))`;

type Named<O> = [] | [name: string] | [name: string, opts: O] | [opts: O];
const split = <O>(args: Named<O>): { name?: string; opts?: O } =>
  typeof args[0] === "string" ? { name: args[0], opts: args[1] as O | undefined } : { opts: args[0] as O | undefined };

export function text(name?: string) {
  return name ? sqliteText(name) : sqliteText();
}

/** pg uuid → TEXT. */
export const uuid = text;

/** pg text().array() → JSON text. The sync script rewrites `text().array()` to this. */
export function textArray(name?: string) {
  return (name ? sqliteText(name, { mode: "json" }) : sqliteText({ mode: "json" })).$type<string[]>();
}

export function jsonb(name?: string) {
  return name ? sqliteText(name, { mode: "json" }) : sqliteText({ mode: "json" });
}

export function boolean(name?: string) {
  return name ? sqliteInteger(name, { mode: "boolean" }) : sqliteInteger({ mode: "boolean" });
}

export function integer(name?: string) {
  return name ? sqliteInteger(name) : sqliteInteger();
}
export const smallint = integer;

/** pg bigint({ mode: "number" }) → INTEGER. Only number mode is used in the schema. */
export function bigint(...args: Named<{ mode: "number" }>) {
  const { name } = split(args);
  return integer(name);
}

/** pg timestamp → epoch ms INTEGER, read as Date. Time zones: stored as UTC instants either way. */
export function timestamp(...args: Named<{ withTimezone?: boolean; mode?: "date" }>) {
  const { name } = split(args);
  return name ? sqliteInteger(name, { mode: "timestamp_ms" }) : sqliteInteger({ mode: "timestamp_ms" });
}

/** pg date (string mode) → "YYYY-MM-DD" TEXT. */
export function date(...args: Named<{ mode?: "string" }>) {
  const { name } = split(args);
  return text(name);
}

/** pg numeric(precision, scale) → NUMERIC affinity, read as string like pg. */
export function numeric(...args: Named<{ precision?: number; scale?: number }>) {
  const { name } = split(args);
  return name ? sqliteNumeric(name) : sqliteNumeric();
}

/** pg bytea customType → BLOB holding a Buffer (Workers: needs nodejs_compat). */
export function bytea(name?: string) {
  return name ? blob(name, { mode: "buffer" }) : blob({ mode: "buffer" });
}

/**
 * pg enum → a TEXT column factory with the same call shape (`jobStage()` / `jobStage("stage")`)
 * and `.enumValues`. Postgres rejects an unknown value; D1 doesn't, so writes rely on Zod/Drizzle types.
 */
export function pgEnum<const T extends readonly [string, ...string[]]>(_enumName: string, values: T) {
  const values_ = values as unknown as [T[number], ...T[number][]];
  const column = (name?: string) => (name ? sqliteText(name, { enum: values_ }) : sqliteText({ enum: values_ }));
  return Object.assign(column, { enumName: _enumName, enumValues: values_ });
}
