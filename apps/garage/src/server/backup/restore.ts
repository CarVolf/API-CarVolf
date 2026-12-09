import "server-only";
import { and, desc, eq, gt, ne, sql, type SQL } from "drizzle-orm";
import { invoice } from "@bms-carvolf/database/schema";
import { db } from "@/server/db";
import type { Tx } from "@/server/db/types";
import { logActivity } from "@/server/audit";
import { recordSecurityEvent } from "@/server/auth/security-events";
import type { AppContext } from "@/server/auth/session";
import { log } from "@/server/observability/logger";
import { garageFilter } from "./create";
import { BackupFileError, schemaPosition, unpackBackup, type Manifest, type TableRows } from "./format";
import { backupPlan, KEPT_SETTING_KEYS, type TableInfo } from "./tables";

/*
 * Restoring a backup replaces the garage's backed-up data with the backup's, in one transaction
 * (docs/architecture/garage-backup-and-caching.md → Restore). The caller takes the safety backup
 * first and has checked who may restore. Rules that keep the rest of the system honest:
 *
 * - Only `restore` tables are written; people, access, plan and the audit trail stay as they are.
 * - Every inserted row is forced into this garage (garage_id is the restoring garage's; child rows
 *   only under this garage's parents), whatever the file says.
 * - Links to things outside the backup that no longer exist (a removed staff member, a deleted
 *   master) are cleared when the column allows it; rows that the database would have deleted with
 *   them (cascade) are left out and counted.
 * - Document numbers never go backwards: each series keeps the higher of the backup's and today's.
 * - stock_level and stock_movement are loaded as one snapshot (the one place stock changes outside
 *   src/server/inventory/stock.ts), and the restore stops unless every level equals its movements.
 */

const q = (name: string) => `"${name.replace(/"/g, '""')}"`;
/** Rows per INSERT, and the most JSON text per INSERT, whichever comes first. */
const BATCH_ROWS = 500;
const BATCH_CHARS = 2_000_000;

export class RestoreError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "RestoreError";
  }
}

export type OpenedBackup = { manifest: Manifest; rows: TableRows };

/** Opens a backup file for this garage, refusing one from another garage or a newer version of the app. */
export function openBackupFor(garageId: string, file: Buffer): OpenedBackup {
  const opened = unpackBackup(file);
  if (opened.manifest.garageId !== garageId) throw new BackupFileError("This backup belongs to another garage.");
  if (schemaPosition(opened.manifest.schema) < 0) {
    throw new BackupFileError("This backup was made by a newer version of CarVolf. It can be restored once this server is updated.");
  }
  return opened;
}

export type RestorePreview = {
  createdAt: string;
  kind: Manifest["kind"];
  tables: { name: string; inBackup: number; now: number }[];
  /** Invoices issued after the backup was taken: restoring removes them. */
  invoicesAfter: { number: string | null; issuedAt: Date | null }[];
  invoicesAfterCount: number;
};

export async function previewRestore(garageId: string, opened: OpenedBackup): Promise<RestorePreview> {
  const plan = backupPlan().filter((t) => t.mode === "restore");
  const counts = await Promise.all(
    plan.map(async (t) => {
      const res = await db.execute<{ n: number }>(sql`select count(*)::int as n from ${sql.raw(q(t.name))} r where ${garageFilter(t, garageId)}`);
      return { name: t.name, inBackup: opened.manifest.tables[t.name]?.rows ?? 0, now: res.rows[0]?.n ?? 0 };
    }),
  );
  const after = and(eq(invoice.garageId, garageId), ne(invoice.status, "draft"), gt(invoice.issuedAt, new Date(opened.manifest.createdAt)));
  const [invoicesAfter, [total]] = await Promise.all([
    db.select({ number: invoice.number, issuedAt: invoice.issuedAt }).from(invoice).where(after).orderBy(desc(invoice.issuedAt)).limit(20),
    db.select({ n: sql<number>`count(*)::int` }).from(invoice).where(after),
  ]);
  return {
    createdAt: opened.manifest.createdAt,
    kind: opened.manifest.kind,
    tables: counts.filter((c) => c.inBackup > 0 || c.now > 0),
    invoicesAfter,
    invoicesAfterCount: total?.n ?? 0,
  };
}

/** One column's value on insert. */
function columnExpr(t: TableInfo, column: string, restored: Set<string>, garageId: string): SQL {
  if (column === "garage_id" && t.hasGarageId) return sql`${garageId}::uuid`;
  const fk = t.foreignKeys.find((f) => f.column === column);
  const col = sql.raw(`r.${q(column)}`);
  // A nullable link to something outside the backup: kept only if it still exists.
  if (fk && !restored.has(fk.refTable) && !fk.notNull) {
    return sql`(select x.${sql.raw(q(fk.refColumn))} from ${sql.raw(q(fk.refTable))} x where x.${sql.raw(q(fk.refColumn))} = ${col})`;
  }
  return col;
}

/** Which of the file's rows may go in: this garage's only, and not rows the database would have cascaded away. */
function rowFilters(t: TableInfo, restored: Set<string>, garageId: string): SQL[] {
  const filters: SQL[] = [];
  if (t.scope.by === "parent") {
    filters.push(sql`r.${sql.raw(q(t.scope.column))} in (select p.id from ${sql.raw(q(t.scope.parent))} p where p.garage_id = ${garageId}::uuid)`);
  }
  if (t.name === "garage_setting") {
    filters.push(sql`r.key not in (${sql.join(KEPT_SETTING_KEYS.map((k) => sql`${k}`), sql`, `)})`);
  }
  for (const fk of t.foreignKeys) {
    if (restored.has(fk.refTable) || fk.column === "garage_id" || !fk.notNull || fk.onDelete !== "cascade") continue;
    filters.push(sql`exists (select 1 from ${sql.raw(q(fk.refTable))} x where x.${sql.raw(q(fk.refColumn))} = r.${sql.raw(q(fk.column))})`);
  }
  return filters;
}

function batches(rows: string[]): string[][] {
  const out: string[][] = [];
  let cur: string[] = [];
  let chars = 0;
  for (const r of rows) {
    if (cur.length >= BATCH_ROWS || (cur.length > 0 && chars + r.length > BATCH_CHARS)) {
      out.push(cur);
      cur = [];
      chars = 0;
    }
    cur.push(r);
    chars += r.length;
  }
  if (cur.length) out.push(cur);
  return out;
}

async function insertTable(tx: Tx, t: TableInfo, rows: string[], columns: string[], restored: Set<string>, garageId: string): Promise<number> {
  if (rows.length === 0 || columns.length === 0) return 0;
  const target = sql.join(columns.map((c) => sql.raw(q(c))), sql`, `);
  const values = sql.join(columns.map((c) => columnExpr(t, c, restored, garageId)), sql`, `);
  const filters = rowFilters(t, restored, garageId);
  const where = filters.length ? sql` where ${sql.join(filters, sql` and `)}` : sql``;
  let inserted = 0;
  for (const batch of batches(rows)) {
    const json = `[${batch.join(",")}]`;
    const res = await tx.execute(
      sql`insert into ${sql.raw(q(t.name))} (${target}) select ${values} from json_populate_recordset(null::${sql.raw(q(t.name))}, ${json}::json) r${where}`,
    );
    inserted += res.rowCount ?? 0;
  }
  return inserted;
}

export type RestoreResult = { restored: Record<string, number>; skipped: Record<string, number> };

type Actor = Pick<AppContext, "user" | "garage" | "staff">;

/** Replaces the garage's data with the backup's. Throws RestoreError, leaving everything as it was, when it can't. */
export async function restoreBackup(opts: {
  garageId: string;
  opened: OpenedBackup;
  backupId: string | null;
  safetyBackupId: string;
  actor: Actor;
  headers?: Pick<Headers, "get"> | null;
}): Promise<RestoreResult> {
  const { garageId, opened, actor } = opts;
  const plan = backupPlan().filter((t) => t.mode === "restore");
  const restoredNames = new Set(plan.map((t) => t.name));
  const result: RestoreResult = { restored: {}, skipped: {} };

  try {
    await db.transaction(async (tx) => {
      // Stop well before the function's 300 s limit, rather than be cut off mid-way.
      await tx.execute(sql`set local statement_timeout = '240s'`);
      await tx.execute(sql`set local lock_timeout = '20s'`);
      // Table locks: writes to these tables (every garage's) wait until the restore commits; reads carry on.
      await tx.execute(sql.raw(`lock table ${plan.map((t) => q(t.name)).join(", ")} in share row exclusive mode`));

      const seq = await tx.execute<{ j: string | null }>(
        sql`select json_agg(row_to_json(d))::text as j from document_sequence d where d.garage_id = ${garageId}::uuid`,
      );
      const currentSequences = seq.rows[0]?.j ?? null;

      for (const t of [...plan].reverse()) {
        const keep = t.name === "garage_setting" ? sql` and r.key not in (${sql.join(KEPT_SETTING_KEYS.map((k) => sql`${k}`), sql`, `)})` : sql``;
        await tx.execute(sql`delete from ${sql.raw(q(t.name))} r where ${garageFilter(t, garageId)}${keep}`);
      }

      for (const t of plan) {
        const rows = opened.rows.get(t.name) ?? [];
        const inFile = new Set(opened.manifest.tables[t.name]?.columns ?? []);
        const columns = t.columns.filter((c) => inFile.has(c));
        const n = await insertTable(tx, t, rows, columns, restoredNames, garageId);
        result.restored[t.name] = n;
        // Settings the restore keeps (the backup schedule) aren't "skipped".
        const expected = t.name === "garage_setting" ? rows.filter((r) => !KEPT_SETTING_KEYS.includes((JSON.parse(r) as { key?: string }).key ?? "")).length : rows.length;
        if (n < expected) result.skipped[t.name] = expected - n;
      }

      // Document numbers never go backwards.
      if (currentSequences) {
        await tx.execute(sql`
          insert into document_sequence (garage_id, kind, period, next_value)
          select ${garageId}::uuid, s.kind, s.period, s.next_value from json_populate_recordset(null::document_sequence, ${currentSequences}::json) s
          on conflict (garage_id, kind, period) do update set next_value = greatest(document_sequence.next_value, excluded.next_value)`);
      }

      // Stock levels must equal their movements, as stock.ts keeps them.
      const stock = await tx.execute<{ n: number }>(sql`
        select count(*)::int as n from (
          select l.part_id, l.branch_id, l.on_hand from stock_level l where l.garage_id = ${garageId}::uuid
        ) l full join (
          select m.part_id, m.branch_id, sum(m.quantity) as q from stock_movement m where m.garage_id = ${garageId}::uuid group by 1, 2
        ) m on m.part_id = l.part_id and m.branch_id = l.branch_id
        where coalesce(l.on_hand, 0) <> coalesce(m.q, 0)`);
      if ((stock.rows[0]?.n ?? 0) > 0) {
        throw new RestoreError("The backup's stock levels don't match its stock movements, so it wasn't restored. Ask CarVolf support.");
      }

      const total = Object.values(result.restored).reduce((a, b) => a + b, 0);
      await logActivity(tx, actor, {
        action: "restore",
        entityType: "garage_backup",
        entityId: opts.backupId ?? undefined,
        summary: `Restored the backup from ${opened.manifest.createdAt} (${total} records). Safety backup ${opts.safetyBackupId}.`,
        after: { backupCreatedAt: opened.manifest.createdAt, safetyBackupId: opts.safetyBackupId, restored: result.restored, skipped: result.skipped },
      });
      await recordSecurityEvent(tx, {
        event: "garage_restored",
        userId: actor.user.id,
        headers: opts.headers,
        detail: { garageId, backupCreatedAt: opened.manifest.createdAt, safetyBackupId: opts.safetyBackupId },
      });
    });
  } catch (err) {
    if (err instanceof RestoreError) throw err;
    log.error("backup.restore_failed", { garageId, ...pgErrorFacts(err) });
    throw new RestoreError(describeFailure(err), { cause: err });
  }
  return result;
}

/** The Postgres error's code and names only: Drizzle's message carries the row values (customer details), which never go to logs. */
function pgErrorFacts(err: unknown) {
  const e = err as { code?: string; table?: string; constraint?: string; cause?: { code?: string; table?: string; constraint?: string } };
  const pg = e.cause ?? e;
  return { code: pg.code ?? null, table: pg.table ?? null, constraint: pg.constraint ?? null };
}

/** A database error, in words a garage owner can act on. Never the SQL or the values. */
function describeFailure(err: unknown): string {
  const e = err as { code?: string; table?: string; cause?: { code?: string; table?: string } };
  const code = e.code ?? e.cause?.code;
  const table = (e.table ?? e.cause?.table)?.replace(/_/g, " ");
  if (code === "57014") return "The restore took too long and was stopped. Nothing was changed. Ask CarVolf support.";
  if (code === "55P03") return "The garage was busy and the restore couldn't start. Nothing was changed. Try again in a minute.";
  if (code === "23503") return `The backup refers to records that no longer exist${table ? ` (${table})` : ""}, such as a deleted branch. Nothing was changed. Ask CarVolf support.`;
  if (code === "23505") return "The backup clashes with records that already exist. Nothing was changed. Ask CarVolf support.";
  return "The restore failed. Nothing was changed. Ask CarVolf support.";
}
