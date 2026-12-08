// Runs `drizzle-kit migrate` while holding a Postgres advisory lock, so two builds migrating the same
// database never run at once. Both Vercel projects (garage and console) migrate from
// vercel-migrate.sh. On the Hobby plan their builds run one after the other, but on a plan with
// concurrent builds they could overlap. drizzle-kit takes no lock itself: it reads the newest applied
// migration and then applies everything after it in one transaction, so a second run started
// mid-way would repeat the same files and fail. With the lock, the second run waits, then finds
// nothing pending. Uses DATABASE_URL (a direct, non-pooled URL: session locks need one backend).
// Prints no URL.
import { spawn } from "node:child_process";
import pg from "pg";

// Any constant shared by every run: "cvbms_migrate" as a 32-bit integer.
const LOCK_KEY = 0x6376_6d67;
const LOCK_WAIT = "15min";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("migrate-locked: DATABASE_URL is not set");
  process.exit(1);
}

const client = new pg.Client({ connectionString: url.replace(/([?&]sslmode=)(prefer|require|verify-ca)(?=&|$)/i, "$1verify-full"), connectionTimeoutMillis: 15_000 });
await client.connect();
try {
  await client.query(`set statement_timeout = '${LOCK_WAIT}'`);
  const { rows } = await client.query("select pg_try_advisory_lock($1) as got", [LOCK_KEY]);
  if (!rows[0].got) {
    console.log("migrate-locked: another build is migrating this database; waiting for it");
    await client.query("select pg_advisory_lock($1)", [LOCK_KEY]);
  }
  const code = await new Promise((resolve) => {
    const child = spawn("npx", ["drizzle-kit", "migrate"], { stdio: "inherit", env: process.env });
    child.on("exit", (c, signal) => resolve(c ?? (signal ? 1 : 0)));
    child.on("error", (err) => {
      console.error(`migrate-locked: could not start drizzle-kit: ${err.message}`);
      resolve(1);
    });
  });
  await client.query("select pg_advisory_unlock($1)", [LOCK_KEY]);
  process.exitCode = code;
} catch (err) {
  console.error(`migrate-locked: ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
} finally {
  await client.end();
}
