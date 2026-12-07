/**
 * Restore drill without pg_dump/pg_restore (Node + the pg package only). Use it where the
 * PostgreSQL client tools aren't installed; scripts/db-restore-drill.sh is the pg_restore path.
 *
 *   1. Backup: reads the source inside one REPEATABLE READ, READ ONLY transaction (a consistent
 *      snapshot), writes every public table as gzipped NDJSON in foreign-key order, plus a
 *      manifest (row counts, latest invoice and payment) taken from the same snapshot.
 *   2. Restore: into an EMPTY scratch database, applies the migrations the backup had (the manifest's
 *      count, from packages/database/drizzle), clears the rows those migrations seed (the backup holds
 *      its own copy of them), loads the rows in one transaction, then applies any newer migrations.
 *   3. Verify: scripts/db-verify.ts checks against the manifest and prints PASS/FAIL. Rows that the
 *      newer migrations add or remove are counted into the expected totals and listed.
 *
 *   npx tsx scripts/db-restore-drill.ts --source <url> --target <empty scratch url> [--out .data/backups/x.ndjson.gz]
 *   npx tsx scripts/db-restore-drill.ts --from .data/backups/x.ndjson.gz --target <empty scratch url>
 *
 * Runs from any directory; without --out the backup goes to apps/garage/.data/backups. The source is only read. The target must have no tables in public. The file holds customer PII:
 * keep it on encrypted storage and delete it after the drill (see docs/operations/runbook.md).
 */
import { createReadStream, createWriteStream, mkdirSync, rmSync, writeFileSync } from "node:fs";
import path, { dirname } from "node:path";
import { createInterface } from "node:readline";
import { createGunzip, createGzip } from "node:zlib";
import { once } from "node:events";
import { parseArgs } from "node:util";
import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { captureManifest, listTables, printSummary, verify, type Manifest } from "./db-verify";
import { BACKUP_DIR, MIGRATIONS_FOLDER, describeError, journalEntries, migrationsPrefix, widenConnectTimeout } from "./lib/drill";

const BATCH = 2000;

const { values: args } = parseArgs({
  options: { source: { type: "string" }, target: { type: "string" }, out: { type: "string" }, from: { type: "string" } },
});

const seconds = (t: number) => `${((Date.now() - t) / 1000).toFixed(1)}s`;

/** Public tables ordered so every table comes after the tables it references. */
async function fkOrder(c: pg.ClientBase): Promise<string[]> {
  const tables = (await c.query<{ t: string }>(`select table_name t from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by 1`)).rows.map((r) => r.t);
  const edges = (
    await c.query<{ child: string; parent: string }>(`select cl.relname child, pr.relname parent from pg_constraint k
      join pg_class cl on cl.oid = k.conrelid join pg_class pr on pr.oid = k.confrelid join pg_namespace n on n.oid = cl.relnamespace
      where k.contype = 'f' and n.nspname = 'public' and cl.relname <> pr.relname`)
  ).rows;
  const deps = new Map(tables.map((t) => [t, new Set<string>()]));
  for (const e of edges) deps.get(e.child)?.add(e.parent);
  const order: string[] = [];
  const done = new Set<string>();
  while (order.length < tables.length) {
    const ready = tables.filter((t) => !done.has(t) && [...deps.get(t)!].every((p) => done.has(p)));
    if (ready.length === 0) throw new Error(`Foreign-key cycle between: ${tables.filter((t) => !done.has(t)).join(", ")}`);
    for (const t of ready) {
      order.push(t);
      done.add(t);
    }
  }
  return order;
}

async function backup(sourceUrl: string, file: string): Promise<Manifest> {
  const t = Date.now();
  const src = new pg.Client({ connectionString: sourceUrl });
  await src.connect();
  mkdirSync(dirname(file), { recursive: true });
  const gzip = createGzip();
  const out = createWriteStream(file);
  gzip.pipe(out);
  const write = async (line: string) => {
    if (!gzip.write(line + "\n")) await once(gzip, "drain");
  };
  try {
    await src.query("begin isolation level repeatable read read only");
    const manifest = await captureManifest(src);
    await write(JSON.stringify({ manifest }));
    for (const table of await fkOrder(src)) {
      // row_to_json text is passed through untouched (no JS number parsing of bigint/numeric).
      await src.query(`declare dump no scroll cursor for select row_to_json(t)::text as r from "${table}" t`);
      for (;;) {
        const { rows } = await src.query<{ r: string }>(`fetch ${BATCH} from dump`);
        if (rows.length === 0) break;
        for (const row of rows) await write(`{"t":${JSON.stringify(table)},"r":${row.r}}`);
      }
      await src.query("close dump");
    }
    await src.query("commit");
    gzip.end();
    await once(out, "finish");
    console.log(`Backup: ${Object.values(manifest.counts).reduce((s, n) => s + n, 0).toLocaleString("en-IN")} rows from ${Object.keys(manifest.counts).length} tables → ${file} (${seconds(t)})`);
    return manifest;
  } finally {
    await src.end();
  }
}

function backupLines(file: string) {
  return createInterface({ input: createReadStream(file).pipe(createGunzip()), crlfDelay: Infinity });
}

async function readManifest(file: string): Promise<Manifest> {
  const lines = backupLines(file);
  for await (const line of lines) {
    if (!line) continue;
    lines.close();
    const parsed = JSON.parse(line) as { manifest?: Manifest };
    if (parsed.manifest) return parsed.manifest;
    break;
  }
  throw new Error("Backup file has no manifest line.");
}

async function rowCounts(c: pg.ClientBase): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  for (const t of await listTables(c)) counts[t] = Number((await c.query(`select count(*)::bigint n from "${t}"`)).rows[0].n);
  return counts;
}

/** Restores the file and returns the manifest to verify against (row changes from newer migrations included). */
async function restore(file: string, targetUrl: string): Promise<Manifest> {
  const manifest = await readManifest(file);
  const total = journalEntries();
  if (manifest.migrations > total) {
    throw new Error(`The backup has ${manifest.migrations} migrations applied; this checkout has ${total}. Check out a commit at least as new as the backup.`);
  }
  // A backup without drizzle's table (taken outside the app's migrations) is loaded into the current schema.
  const had = manifest.migrations || total;
  if (!manifest.migrations) console.log("Backup records no migrations; loading into the current schema.");

  const target = new pg.Client({ connectionString: targetUrl });
  await target.connect();
  const prefix = had < total ? migrationsPrefix(had) : null;
  try {
    const existing = Number((await target.query(`select count(*)::int n from information_schema.tables where table_schema = 'public'`)).rows[0].n);
    if (existing > 0) throw new Error("Target database is not empty. Restore drills only run into an empty scratch database.");

    let t = Date.now();
    await migrate(drizzle(target), { migrationsFolder: prefix ?? MIGRATIONS_FOLDER });
    console.log(`Migrations applied to scratch: ${had} of ${total}, as in the backup (${seconds(t)})`);

    t = Date.now();
    let table = "";
    let batch: string[] = [];
    let rows = 0;
    const flush = async () => {
      if (batch.length === 0) return;
      await target.query(`insert into "${table}" select * from json_populate_recordset(null::"${table}", $1::json)`, [`[${batch.join(",")}]`]);
      rows += batch.length;
      batch = [];
    };
    await target.query("begin");
    // Some migrations insert master rows (facility_master, fuel_master, …). The backup holds the
    // source's copy of those rows, edits and deletions included, so it replaces them.
    const seeded = Object.entries(await rowCounts(target)).filter(([, n]) => n > 0);
    if (seeded.length) {
      await target.query(`truncate ${seeded.map(([name]) => `"${name}"`).join(", ")} cascade`);
      console.log(`Cleared ${seeded.reduce((sum, [, n]) => sum + n, 0)} migration-seeded rows (${seeded.map(([name]) => name).join(", ")}); the backup's rows replace them`);
    }
    let first = true;
    for await (const line of backupLines(file)) {
      if (!line) continue;
      if (first) {
        first = false; // the manifest, read above
        continue;
      }
      // Lines look like {"t":"table","r":{...}}; slice the row text out without parsing it.
      const tEnd = line.indexOf('","r":');
      const name = line.slice(6, tEnd);
      if (name !== table) {
        await flush();
        table = name;
      }
      batch.push(line.slice(tEnd + 6, -1));
      if (batch.length >= BATCH) await flush();
    }
    await flush();
    await target.query("commit");
    console.log(`Loaded ${rows.toLocaleString("en-IN")} rows (${seconds(t)})`);

    if (had === total) {
      console.log("No newer migrations to apply");
      return manifest;
    }
    // Newer migrations run over the restored rows, as they would on the source. Any rows they add
    // or remove are added to the expected counts, so verification still catches lost rows.
    const loaded = await rowCounts(target);
    t = Date.now();
    await migrate(drizzle(target), { migrationsFolder: MIGRATIONS_FOLDER });
    const after = await rowCounts(target);
    console.log(`Newer migrations applied: ${total - had} (${seconds(t)})`);
    const counts = { ...manifest.counts };
    for (const [name, n] of Object.entries(after)) {
      const delta = n - (loaded[name] ?? 0);
      if (delta === 0) continue;
      counts[name] = (counts[name] ?? 0) + delta;
      console.log(`  ${name}: ${delta > 0 ? "+" : ""}${delta} rows from the newer migrations`);
    }
    return { ...manifest, counts };
  } catch (err) {
    await target.query("rollback").catch(() => {});
    throw err;
  } finally {
    if (prefix) rmSync(prefix, { recursive: true, force: true });
    await target.end();
  }
}

async function main() {
  const target = args.target;
  if (!target) throw new Error("--target <empty scratch database url> is required");
  if (args.source && new URL(args.source).toString() === new URL(target).toString()) throw new Error("Source and target are the same database.");
  if (new URL(target).port === "6006") throw new Error("Refusing to restore into the development database (port 6006).");

  widenConnectTimeout();
  const started = Date.now();
  let file = args.from;
  if (!file) {
    if (!args.source) throw new Error("Pass --source <url> (backup then restore) or --from <file> (restore an existing backup).");
    file = args.out ?? path.join(BACKUP_DIR, `drill-${new Date().toISOString().replace(/[:.]/g, "-")}.ndjson.gz`);
    await backup(args.source, file);
  }
  const manifest = await restore(file, target);
  if (!args.from) writeFileSync(`${file}.manifest.json`, JSON.stringify(await readManifest(file), null, 2));

  const c = new pg.Client({ connectionString: target });
  await c.connect();
  try {
    console.log("\nVerification");
    const ok = printSummary(await verify(c, manifest, journalEntries()));
    console.log(`Total drill time: ${seconds(started)}`);
    process.exitCode = ok ? 0 : 1;
  } finally {
    await c.end();
  }
}

main().catch((err) => {
  console.error(describeError(err));
  process.exit(1);
});
