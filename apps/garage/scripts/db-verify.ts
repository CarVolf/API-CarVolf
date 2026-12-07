/**
 * Verification query set for backups and restore drills. Checks a restored database and prints a
 * PASS/FAIL summary (exit code 1 on FAIL):
 *
 *   - every migration in packages/database/drizzle/meta/_journal.json is recorded as applied
 *   - row counts per table match the manifest written at backup time (or a live source)
 *   - the latest invoice and payment match the manifest
 *   - every document counter is past the highest number already issued (no future collisions)
 *   - spot FK sanity: no orphan jobs, invoices or payment allocations
 *
 *   npx tsx scripts/db-verify.ts --target <restored url> --manifest backup.manifest.json
 *   npx tsx scripts/db-verify.ts --target <url> --write-manifest out.json   # capture a manifest
 *   npx tsx scripts/db-verify.ts --target <url> --assert-empty              # exit 2 unless public has no tables
 *
 * Runs from any directory. Read-only on both databases.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import pg from "pg";
import { describeError, journalEntries, widenConnectTimeout } from "./lib/drill";

export type Manifest = {
  takenAt: string;
  migrations: number;
  counts: Record<string, number>;
  latestInvoice: { number: string | null; issuedAt: string | null } | null;
  latestPayment: { receiptNumber: string; receivedAt: string } | null;
};

type Check = { name: string; status: "PASS" | "WARN" | "FAIL"; detail: string };

/** Base tables in public, excluding drizzle's own bookkeeping. */
export async function listTables(c: pg.ClientBase): Promise<string[]> {
  const { rows } = await c.query<{ t: string }>(`select table_name t from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by 1`);
  return rows.map((r) => r.t);
}

export async function captureManifest(c: pg.ClientBase): Promise<Manifest> {
  const counts: Record<string, number> = {};
  for (const t of await listTables(c)) {
    counts[t] = Number((await c.query(`select count(*)::bigint n from "${t}"`)).rows[0].n);
  }
  const inv = (await c.query(`select number, issued_at from invoice where status <> 'draft' order by issued_at desc nulls last, id desc limit 1`)).rows[0];
  const pay = (await c.query(`select receipt_number, received_at from payment order by received_at desc, id desc limit 1`)).rows[0];
  return {
    takenAt: new Date().toISOString(),
    migrations: await appliedMigrations(c),
    counts,
    latestInvoice: inv ? { number: inv.number, issuedAt: inv.issued_at?.toISOString() ?? null } : null,
    latestPayment: pay ? { receiptNumber: pay.receipt_number, receivedAt: pay.received_at.toISOString() } : null,
  };
}

async function appliedMigrations(c: pg.ClientBase): Promise<number> {
  try {
    return Number((await c.query(`select count(*)::int n from drizzle.__drizzle_migrations`)).rows[0].n);
  } catch {
    return 0;
  }
}

/** Highest trailing number issued per counter, compared with next_value. */
const SEQUENCE_SOURCES: Record<string, { table: string; column: string; where?: string }> = {
  job: { table: "job", column: "job_number" },
  inspection: { table: "inspection", column: "number" },
  estimate: { table: "estimate", column: "number" },
  work_order: { table: "work_order", column: "number" },
  invoice: { table: "invoice", column: "number", where: "kind = 'tax_invoice'" },
  payment_memo: { table: "invoice", column: "number", where: "kind = 'payment_memo'" },
  receipt: { table: "payment", column: "receipt_number" },
  gate_pass: { table: "gate_pass", column: "number" },
  purchase_order: { table: "purchase_order", column: "number" },
  customer: { table: "customer", column: "code" },
  employee: { table: "staff", column: "employee_code" },
};

export async function verify(target: pg.ClientBase, expected: Manifest | null, journalEntries: number): Promise<Check[]> {
  const checks: Check[] = [];
  const applied = await appliedMigrations(target);
  checks.push({
    name: "migrations applied",
    status: applied >= journalEntries ? "PASS" : "FAIL",
    detail: `${applied} recorded, ${journalEntries} in packages/database/drizzle/meta/_journal.json`,
  });

  const actual = await captureManifest(target);
  if (expected) {
    const tables = new Set([...Object.keys(expected.counts), ...Object.keys(actual.counts)]);
    const missing: string[] = [];
    const differ: string[] = [];
    for (const t of [...tables].sort()) {
      const e = expected.counts[t];
      const a = actual.counts[t];
      if (a === undefined) missing.push(t);
      else if (e !== undefined && e !== a) differ.push(`${t} ${a}/${e}`);
    }
    checks.push({ name: "tables present", status: missing.length ? "FAIL" : "PASS", detail: missing.length ? `missing: ${missing.join(", ")}` : `${Object.keys(actual.counts).length} tables` });
    // pg_dump reads one snapshot; a manifest captured separately can trail a busy database by a few rows.
    const total = Object.values(expected.counts).reduce((s, n) => s + n, 0);
    const drift = differ.length ? differ.map((d) => d.split(" ")[1]!.split("/").map(Number)).reduce((s, [a, e]) => s + Math.abs(a! - e!), 0) : 0;
    checks.push({
      name: "row counts match manifest",
      status: differ.length === 0 ? "PASS" : drift <= Math.max(10, total * 0.001) ? "WARN" : "FAIL",
      detail: differ.length ? `restored/expected: ${differ.slice(0, 8).join(", ")}${differ.length > 8 ? " …" : ""}` : `${total.toLocaleString("en-IN")} rows across ${Object.keys(expected.counts).length} tables`,
    });
    const sameInvoice = JSON.stringify(actual.latestInvoice) === JSON.stringify(expected.latestInvoice);
    checks.push({ name: "latest invoice", status: sameInvoice ? "PASS" : "WARN", detail: `${actual.latestInvoice?.number ?? "none"} at ${actual.latestInvoice?.issuedAt ?? "-"}` });
    const samePayment = JSON.stringify(actual.latestPayment) === JSON.stringify(expected.latestPayment);
    checks.push({ name: "latest payment", status: samePayment ? "PASS" : "WARN", detail: `${actual.latestPayment?.receiptNumber ?? "none"} at ${actual.latestPayment?.receivedAt ?? "-"}` });
  } else {
    const total = Object.values(actual.counts).reduce((s, n) => s + n, 0);
    checks.push({ name: "row counts", status: total > 0 ? "PASS" : "FAIL", detail: `${total.toLocaleString("en-IN")} rows (no manifest to compare)` });
  }

  // Counters: next_value must be greater than every number already issued in that series.
  const behind: string[] = [];
  const seqs = (await target.query<{ garage_id: string; kind: string; period: string; next_value: string }>(`select garage_id, kind, period, next_value from document_sequence`)).rows;
  for (const s of seqs) {
    const src = SEQUENCE_SOURCES[s.kind];
    if (!src) continue;
    const { rows } = await target.query(
      `select coalesce(max(substring(${src.column} from '(\\d+)$')::bigint), 0) as max from ${src.table}
       where garage_id = $1 and ${src.column} is not null and ($2 = '' or ${src.column} like '%' || $2 || '%')${src.where ? ` and ${src.where}` : ""}`,
      [s.garage_id, s.period],
    );
    if (Number(rows[0].max) >= Number(s.next_value)) behind.push(`${s.kind}/${s.period || "-"} next ${s.next_value} <= max ${rows[0].max}`);
  }
  checks.push({ name: "sequence counters past max numbers", status: behind.length ? "FAIL" : "PASS", detail: behind.length ? behind.slice(0, 5).join("; ") : `${seqs.length} counters checked` });

  const orphans = (
    await target.query(`select
      (select count(*) from job j where not exists (select 1 from customer c where c.id = j.customer_id))::int as jobs,
      (select count(*) from invoice i where not exists (select 1 from garage g where g.id = i.garage_id))::int as invoices,
      (select count(*) from payment_allocation a where not exists (select 1 from invoice i where i.id = a.invoice_id))::int as allocations`)
  ).rows[0];
  const orphanTotal = orphans.jobs + orphans.invoices + orphans.allocations;
  checks.push({ name: "referential spot checks", status: orphanTotal ? "FAIL" : "PASS", detail: `orphan jobs ${orphans.jobs}, invoices ${orphans.invoices}, allocations ${orphans.allocations}` });
  return checks;
}

export function printSummary(checks: Check[]): boolean {
  const width = Math.max(...checks.map((c) => c.name.length));
  for (const c of checks) console.log(`  ${c.status.padEnd(4)}  ${c.name.padEnd(width)}  ${c.detail}`);
  const failed = checks.some((c) => c.status === "FAIL");
  console.log(`\nRestore drill: ${failed ? "FAIL" : "PASS"} (${checks.filter((c) => c.status === "WARN").length} warnings)`);
  return !failed;
}

async function cli() {
  const { values } = parseArgs({
    options: { target: { type: "string" }, manifest: { type: "string" }, "write-manifest": { type: "string" }, "assert-empty": { type: "boolean" } },
  });
  if (!values.target) throw new Error("--target <database url> is required");
  widenConnectTimeout();
  const c = new pg.Client({ connectionString: values.target });
  await c.connect();
  try {
    if (values["assert-empty"]) {
      const n = Number((await c.query(`select count(*)::int n from information_schema.tables where table_schema = 'public'`)).rows[0].n);
      if (n > 0) {
        console.error(`Scratch database is not empty (${n} tables). Use a fresh database.`);
        process.exitCode = 2;
      }
      return;
    }
    if (values["write-manifest"]) {
      writeFileSync(values["write-manifest"], JSON.stringify(await captureManifest(c), null, 2));
      console.log(`Manifest written to ${values["write-manifest"]}`);
      return;
    }
    const manifest = values.manifest ? (JSON.parse(readFileSync(values.manifest, "utf8")) as Manifest) : null;
    const ok = printSummary(await verify(c, manifest, journalEntries()));
    process.exitCode = ok ? 0 : 1;
  } finally {
    await c.end();
  }
}

if (process.argv[1]?.endsWith("db-verify.ts")) {
  cli().catch((err) => {
    console.error(describeError(err));
    process.exit(1);
  });
}
