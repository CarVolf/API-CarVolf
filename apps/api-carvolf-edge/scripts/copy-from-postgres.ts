/*
 * Copies tables from a Postgres database into the LOCAL D1 database (wrangler's local state in
 * .wrangler/state, the one `wrangler dev` and `db:migrate:local` use). There is no remote mode: the
 * hosted D1 is filled later from this local one or by the phase 5 tool (ADR 0002 §7), by a person.
 *
 *   SOURCE_DATABASE_URL=postgres://… pnpm --filter api-carvolf-edge db:copy-reference
 *   … db:copy-reference -- --replace      empty the target tables first
 *   … db:copy-reference -- --tables state,city
 *   … db:copy-reference -- --replace --export-sql seed/reference-data.sql
 *        also write the copied tables as SQL, parents first, to load into a hosted D1 later:
 *        wrangler d1 migrations apply carvolf --remote, then
 *        wrangler d1 execute carvolf --remote --file seed/reference-data.sql (run by a person)
 *
 * Rows are read and written through the two generated schemas (same export names), so the column
 * codecs convert each value: numeric quantities to thousandths, timestamps to epoch ms, booleans to
 * 0/1, JSON to text. Every write runs in one D1 batch, so the copy is all or nothing. Afterwards the
 * script compares row counts and a checksum of every row as read back on both sides.
 */
import { createHash } from "node:crypto";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getTableColumns, getTableName, is, sql } from "drizzle-orm";
import { drizzle as drizzleD1 } from "drizzle-orm/d1";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { getTableConfig, PgNumeric, PgTable } from "drizzle-orm/pg-core";
import { SQLiteTable } from "drizzle-orm/sqlite-core";
import pg from "pg";
import { getPlatformProxy } from "wrangler";
import * as pgSchemaModule from "@bms-carvolf/database/schema";
import * as d1Schema from "../src/db/schema";

/** Platform reference data a fresh install needs: no garages, people or sessions. */
// tsx loads @bms-carvolf/database (no "type": "module") as CommonJS: its exports sit under `default`.
const pgSchema = ((pgSchemaModule as { default?: typeof pgSchemaModule }).default ?? pgSchemaModule) as typeof pgSchemaModule;

const REFERENCE_TABLES = [
  "state",
  "city",
  "plan",
  "plan_module",
  "facility_master",
  "fuel_master",
  "transmission_master",
  "vehicle_segment_master",
  "vehicle_make",
  "vehicle_model",
  "vehicle_variant",
  "service_category",
  "service_master",
  "part_category_master",
  "part_brand_master",
  "inventory_master",
];

const MAX_PARAMS = 100; // D1: bound parameters per statement

function arg(name: string) {
  const i = process.argv.indexOf(`--${name}`);
  return i < 0 ? undefined : (process.argv[i + 1] ?? "");
}

/** Export name → table, by SQL name, for both schemas. */
function tablesByName<T>(schema: Record<string, unknown>, kind: new (...a: never[]) => T) {
  const out = new Map<string, { key: string; table: T }>();
  for (const [key, value] of Object.entries(schema)) if (is(value, kind as never)) out.set(getTableName(value as never), { key, table: value as T });
  return out;
}

/** Parents before children, using the Postgres foreign keys among the chosen tables. */
function fkOrder(names: string[], pgTables: Map<string, { table: PgTable }>) {
  const chosen = new Set(names);
  const deps = new Map(names.map((n) => [n, new Set(getTableConfig(pgTables.get(n)!.table).foreignKeys.map((fk) => getTableName(fk.reference().foreignTable)).filter((p) => chosen.has(p) && p !== n))]));
  const done: string[] = [];
  while (done.length < names.length) {
    const next = names.find((n) => !done.includes(n) && [...deps.get(n)!].every((p) => done.includes(p)));
    if (!next) throw new Error(`Foreign-key cycle among: ${names.filter((n) => !done.includes(n)).join(", ")}`);
    done.push(next);
  }
  return done;
}

/** A row as JSON for the checksum, with pg numeric strings normalised ("1.500" → "1.5"). */
function canonical(row: Record<string, unknown>, numericKeys: Set<string>) {
  const norm = Object.fromEntries(
    Object.keys(row)
      .sort()
      .map((k) => {
        const v = row[k];
        if (v == null) return [k, null];
        if (numericKeys.has(k)) return [k, String(v).includes(".") ? String(v).replace(/\.?0+$/, "") : String(v)];
        if (v instanceof Date) return [k, v.getTime()];
        if (v instanceof Uint8Array) return [k, Buffer.from(v).toString("base64")];
        return [k, v];
      }),
  );
  return JSON.stringify(norm);
}

/** A value as a SQLite literal. */
function literal(v: unknown): string {
  if (v === null || v === undefined) return "NULL";
  if (typeof v === "number" || typeof v === "bigint") return String(v);
  if (typeof v === "boolean") return v ? "1" : "0";
  if (v instanceof ArrayBuffer || v instanceof Uint8Array) return `X'${Buffer.from(v as Uint8Array).toString("hex")}'`;
  return `'${String(v).replace(/'/g, "''")}'`;
}

/** INSERT statements for the given tables, in the given (parents-first) order, read raw from D1. */
async function exportSql(d1: D1Database, order: string[]) {
  const lines = [
    "-- GENERATED by apps/api-carvolf-edge/scripts/copy-from-postgres.ts (--export-sql). Do not edit.",
    "-- Platform reference data for a fresh CarVolf D1 database. Load after the migrations.",
    `-- Tables, parents first: ${order.join(", ")}`,
  ];
  for (const n of order) {
    const { results } = await d1.prepare(`select * from "${n}" order by rowid`).all<Record<string, unknown>>();
    for (const row of results) {
      const cols = Object.keys(row);
      lines.push(`INSERT INTO "${n}" (${cols.map((c) => `"${c}"`).join(", ")}) VALUES (${cols.map((c) => literal(row[c])).join(", ")});`);
    }
  }
  return lines.join("\n") + "\n";
}

const checksum = (rows: Record<string, unknown>[], numericKeys: Set<string>, idKey: string) =>
  createHash("sha256")
    .update(
      rows
        .map((r) => canonical(r, numericKeys))
        .sort()
        .join("\n"),
    )
    .update(idKey)
    .digest("hex")
    .slice(0, 16);

async function main() {
  const url = process.env.SOURCE_DATABASE_URL;
  if (!url) throw new Error("Set SOURCE_DATABASE_URL to the Postgres database to copy from.");
  const names = arg("tables") ? arg("tables")!.split(",").map((s) => s.trim()) : REFERENCE_TABLES;
  const replace = process.argv.includes("--replace");

  const pgTables = tablesByName(pgSchema as Record<string, unknown>, PgTable);
  const d1Tables = tablesByName(d1Schema as Record<string, unknown>, SQLiteTable);
  for (const n of names) if (!pgTables.has(n) || !d1Tables.has(n)) throw new Error(`Unknown table: ${n}`);
  const order = fkOrder(names, pgTables);

  const pool = new pg.Pool({ connectionString: url, max: 2 });
  const source = drizzlePg(pool, { schema: pgSchema, casing: "snake_case" });
  const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const proxy = await getPlatformProxy<{ DB: D1Database }>({ configPath: path.join(appDir, "wrangler.jsonc"), persist: true });
  const target = drizzleD1(proxy.env.DB, { schema: d1Schema, casing: "snake_case" });

  try {
    const existing: string[] = [];
    for (const n of order) {
      const [{ n: count }] = await target.select({ n: sql<number>`count(*)` }).from(d1Tables.get(n)!.table as never);
      if (count > 0) existing.push(`${n} (${count})`);
    }
    if (existing.length && !replace) throw new Error(`Local D1 already has rows in: ${existing.join(", ")}. Re-run with --replace to empty and refill them.`);

    const statements: unknown[] = [];
    if (replace) for (const n of [...order].reverse()) statements.push(target.delete(d1Tables.get(n)!.table as never));
    const read = new Map<string, Record<string, unknown>[]>();
    for (const n of order) {
      const rows = (await source.select().from(pgTables.get(n)!.table as never)) as Record<string, unknown>[];
      read.set(n, rows);
      const columns = Object.keys(getTableConfig(pgTables.get(n)!.table).columns).length || 1;
      const perInsert = Math.max(1, Math.floor(MAX_PARAMS / columns));
      for (let i = 0; i < rows.length; i += perInsert) statements.push(target.insert(d1Tables.get(n)!.table as never).values(rows.slice(i, i + perInsert) as never));
    }
    if (statements.length) await target.batch(statements as never);

    console.log(`Copied into local D1 (${statements.length} statements, one batch):`);
    let mismatches = 0;
    for (const n of order) {
      const numericKeys = new Set(Object.entries(getTableColumns(pgTables.get(n)!.table)).filter(([, c]) => is(c, PgNumeric)).map(([k]) => k));
      const src = read.get(n)!;
      const dst = (await target.select().from(d1Tables.get(n)!.table as never)) as Record<string, unknown>[];
      const a = checksum(src, numericKeys, n);
      const b = checksum(dst, numericKeys, n);
      const ok = src.length === dst.length && a === b;
      if (!ok) mismatches++;
      console.log(`  ${ok ? "ok  " : "DIFF"} ${n.padEnd(24)} ${String(src.length).padStart(5)} → ${String(dst.length).padStart(5)} rows  ${a}${ok ? "" : ` ≠ ${b}`}`);
    }
    if (mismatches) throw new Error(`${mismatches} table(s) differ after the copy.`);
    const exportPath = arg("export-sql");
    if (exportPath) {
      const out = path.resolve(appDir, exportPath);
      await writeFile(out, await exportSql(proxy.env.DB, order));
      console.log(`Wrote ${path.relative(appDir, out)}.`);
    }
  } finally {
    await proxy.dispose();
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
