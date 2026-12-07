/**
 * Shared by the backup, restore-drill and verify scripts: where the migrations live, a migrations
 * folder cut down to the first N entries, the IPv4/IPv6 connect timeout and readable connection errors.
 */
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import net from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

type Journal = { entries: { idx: number; tag: string }[] } & Record<string, unknown>;

/**
 * packages/database/drizzle, found through the @bms-carvolf/database package rather than the working
 * directory, so the scripts run from anywhere.
 */
export const MIGRATIONS_FOLDER = path.join(path.dirname(createRequire(import.meta.url).resolve("@bms-carvolf/database/drizzle-config")), "drizzle");
/** apps/garage/.data/backups: gitignored, wherever the script is run from. */
export const BACKUP_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../.data/backups");
export const JOURNAL_FILE = path.join(MIGRATIONS_FOLDER, "meta", "_journal.json");

function readJournal(): Journal {
  return JSON.parse(readFileSync(JOURNAL_FILE, "utf8")) as Journal;
}

export function journalEntries(): number {
  return readJournal().entries.length;
}

/**
 * A temporary copy of the migrations folder holding only the first `count` entries. Drizzle's
 * migrator applies whatever the journal lists, so this rebuilds a backup's schema exactly as it was.
 * The caller deletes the folder.
 */
export function migrationsPrefix(count: number): string {
  const journal = readJournal();
  const dir = mkdtempSync(path.join(tmpdir(), "cvgarage-migrations-"));
  mkdirSync(path.join(dir, "meta"));
  const entries = journal.entries.slice(0, count);
  for (const e of entries) copyFileSync(path.join(MIGRATIONS_FOLDER, `${e.tag}.sql`), path.join(dir, `${e.tag}.sql`));
  writeFileSync(path.join(dir, "meta", "_journal.json"), JSON.stringify({ ...journal, entries }));
  return dir;
}

/**
 * Node tries IPv6 and IPv4 addresses in turn and gives each 250 ms by default. From India to Neon in
 * US East the first handshake takes longer, every attempt times out and pg reports an AggregateError
 * with an empty message. Same effect as NODE_OPTIONS=--network-family-autoselection-attempt-timeout=3000;
 * a larger value set by the caller is kept.
 */
export function widenConnectTimeout(ms = 3000) {
  if (net.getDefaultAutoSelectFamilyAttemptTimeout() < ms) net.setDefaultAutoSelectFamilyAttemptTimeout(ms);
}

const NETWORK_CODES = new Set(["ETIMEDOUT", "ENETUNREACH", "EHOSTUNREACH"]);

type NetError = Error & { code?: string; address?: string; port?: number };

/** One line per failure, never the connection string (it carries the password). */
export function describeError(err: unknown): string {
  if (!(err instanceof Error)) return String(err);
  const parts: NetError[] = err instanceof AggregateError && err.errors.length ? (err.errors as NetError[]) : [err as NetError];
  // Node's socket errors already read "connect ETIMEDOUT 1.2.3.4:5432"; build that when the message is empty.
  const lines = parts.map((e) => e.message || [e.code ?? e.name, e.address && `${e.address}${e.port ? `:${e.port}` : ""}`].filter(Boolean).join(" "));
  const head = parts.length > 1 ? `Could not connect to the database:\n  ${lines.join("\n  ")}` : lines[0]!;
  if (!parts.some((e) => e.code && NETWORK_CODES.has(e.code))) return head;
  const waited = net.getDefaultAutoSelectFamilyAttemptTimeout();
  return `${head}\nThe database did not answer within ${waited} ms per address. On a slow link (India to Neon in US East) raise it:\n  NODE_OPTIONS=--network-family-autoselection-attempt-timeout=10000\nand check the host is reachable (VPN, firewall, Neon IP allow list).`;
}
