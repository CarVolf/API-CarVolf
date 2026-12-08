// Fails the build when the database at DATABASE_URL lacks a migration this commit bundles, so new
// code never goes live on an old schema. Run by vercel-migrate.sh right after migrating.
//
// Drizzle records each applied migration in drizzle.__drizzle_migrations with created_at set to the
// journal entry's "when". The database is current when its newest created_at is at least the
// journal's last "when": a newer database (rolled-back code) passes. Needs a role that can read the
// drizzle schema (the owner; the runtime role carvolf_app can't). Prints no URL or row data.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import pg from "pg";

const journalUrl = new URL("../../../packages/database/drizzle/meta/_journal.json", import.meta.url);

export function latestBundledMigration(journal = JSON.parse(readFileSync(journalUrl, "utf8"))) {
  const last = journal.entries.at(-1);
  if (!last) throw new Error("the migration journal has no entries");
  return { tag: last.tag, when: Number(last.when) };
}

/** "current" when the database's newest applied migration is at or past the bundled one. */
export function schemaStatus(appliedWhen, bundledWhen) {
  return appliedWhen !== null && appliedWhen >= bundledWhen ? "current" : "behind";
}

async function appliedWhen(url) {
  const client = new pg.Client({ connectionString: url.replace(/([?&]sslmode=)(prefer|require|verify-ca)(?=&|$)/i, "$1verify-full"), connectionTimeoutMillis: 15_000 });
  await client.connect();
  try {
    const { rows } = await client.query("select max(created_at)::text as m from drizzle.__drizzle_migrations");
    return rows[0]?.m == null ? null : Number(rows[0].m);
  } catch (err) {
    // No drizzle schema yet: nothing applied.
    if (err && err.code === "42P01") return null;
    throw err;
  } finally {
    await client.end();
  }
}

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const bundled = latestBundledMigration();
  if (schemaStatus(await appliedWhen(url), bundled.when) === "current") {
    console.log(`schema: current (has ${bundled.tag})`);
    return;
  }
  console.error(`schema: the database is missing migrations up to ${bundled.tag}; refusing to ship code ahead of its schema`);
  process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(`schema: check failed: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  });
}
