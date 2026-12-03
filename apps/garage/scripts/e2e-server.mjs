#!/usr/bin/env node
/*
 * Starts the isolated E2E stack, used as Playwright's webServer command:
 *
 *   1. a fresh PGlite server on E2E_DB_PORT (default 5434), data in .data/e2e/pglite, wiped
 *      on every run;
 *   2. migrations (drizzle-kit), the seed with demo logins, and E2E fixtures
 *      (scripts/e2e-fixtures.ts: customers and vehicles for the tests);
 *   3. a snapshot of the app in .data/e2e/app, served by `next dev` on E2E_APP_PORT
 *      (default 3100).
 *
 * Why a snapshot: Next 16 holds a lock on <distDir>/dev, so a second `next dev` in the project
 * folder exits while the developer's server runs, and distDir lives in next.config.ts. The copy
 * has its own .next (kept between runs as a compile cache) and resolves node_modules from the
 * project root. `next dev` keeps the copy fast to start between runs (no production build).
 * Server output goes to .data/e2e/server.log for debugging failed runs.
 *
 * Secrets come from .env.local at runtime and are passed to children through the environment
 * only; nothing here prints or writes them. The developer's :6006 database and :6002 server
 * are never touched.
 */
import { spawn } from "node:child_process";
import { cpSync, createWriteStream, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const E2E_DIR = path.join(ROOT, ".data", "e2e");
const APP_DIR = path.join(E2E_DIR, "app");
const DB_DIR = path.join(E2E_DIR, "pglite");
const LOG = path.join(E2E_DIR, "server.log");
const PIDS = path.join(E2E_DIR, "pids.json");
const DB_PORT = Number(process.env.E2E_DB_PORT ?? 5434);
const APP_PORT = Number(process.env.E2E_APP_PORT ?? 3100);
const BIN = path.join(ROOT, "node_modules", ".bin");

// .env.local supplies BETTER_AUTH_SECRET and the SEED_* values; the overrides below win.
config({ path: [path.join(ROOT, ".env.local"), path.join(ROOT, ".env")], quiet: true });
const env = {
  ...process.env,
  DATABASE_URL: `postgres://postgres:postgres@127.0.0.1:${DB_PORT}/postgres`,
  BETTER_AUTH_URL: `http://localhost:${APP_PORT}`,
  SEED_DEMO_USERS: "true",
  DEV_LOGIN_AUTOFILL: "false",
  NEXT_TELEMETRY_DISABLED: "1",
  PORT: String(APP_PORT),
};
delete env.NODE_ENV; // let each tool pick its own (next dev → development)

const children = [];
let stopping = false;

function log(msg) {
  process.stdout.write(`[e2e] ${msg}\n`);
}

async function portInUse(port) {
  return new Promise((resolve) => {
    const s = net.connect({ port, host: "127.0.0.1" });
    s.once("connect", () => (s.destroy(), resolve(true)));
    s.once("error", () => resolve(false));
  });
}

async function waitForPort(port, ms) {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    if (await portInUse(port)) return;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Nothing listening on :${port} after ${ms} ms`);
}

function run(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd: ROOT, env, stdio: ["ignore", "pipe", "pipe"], ...opts });
    let out = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (out += d));
    child.on("exit", (code) => (code === 0 ? resolve(out) : reject(new Error(`${path.basename(cmd)} ${args.join(" ")} exited ${code}\n${out}`))));
  });
}

function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const c of children.reverse()) if (c.exitCode === null) c.kill("SIGTERM");
  setTimeout(() => process.exit(code), 1500).unref();
}
process.on("SIGTERM", () => stop(0));
process.on("SIGINT", () => stop(0));

/** Copy the app sources the dev server needs. Keeps .next (the compile cache) between runs. */
function snapshotApp() {
  mkdirSync(APP_DIR, { recursive: true });
  for (const entry of ["src", "public"]) {
    rmSync(path.join(APP_DIR, entry), { recursive: true, force: true });
    cpSync(path.join(ROOT, entry), path.join(APP_DIR, entry), { recursive: true });
  }
  for (const file of ["next.config.ts", "tsconfig.json", "package.json", "components.json"]) {
    if (existsSync(path.join(ROOT, file))) cpSync(path.join(ROOT, file), path.join(APP_DIR, file));
  }
  // Instrumentation and other root-level Next files, if present.
  for (const f of readdirSync(ROOT)) {
    if (/^(instrumentation|instrumentation-client|sentry\.[a-z]+\.config)\.(ts|js|mjs)$/.test(f)) cpSync(path.join(ROOT, f), path.join(APP_DIR, f));
  }
}

async function main() {
  for (const [port, what] of [[DB_PORT, "E2E database"], [APP_PORT, "E2E app"]]) {
    if (await portInUse(port)) throw new Error(`Port ${port} (${what}) is already in use. Stop the old E2E run or set E2E_DB_PORT / E2E_APP_PORT.`);
  }
  mkdirSync(E2E_DIR, { recursive: true });
  rmSync(DB_DIR, { recursive: true, force: true });

  log(`starting PGlite on :${DB_PORT}`);
  const db = spawn(path.join(BIN, "pglite-server"), [`--db=${DB_DIR}`, `--port=${DB_PORT}`, "--max-connections=20"], { cwd: ROOT, env, stdio: ["ignore", "ignore", "inherit"] });
  children.push(db);
  db.on("exit", (code) => !stopping && (log(`PGlite exited (${code})`), stop(1)));
  await waitForPort(DB_PORT, 30_000);

  log("migrating");
  await run(path.join(BIN, "drizzle-kit"), ["migrate"]);
  log("seeding");
  await run(path.join(BIN, "tsx"), ["--conditions=react-server", "scripts/seed.ts"]);
  await run(path.join(BIN, "tsx"), ["--conditions=react-server", "scripts/e2e-fixtures.ts"]);

  snapshotApp();
  log(`starting next dev on :${APP_PORT} (log: .data/e2e/server.log)`);
  const out = createWriteStream(LOG, { flags: "w" });
  const next = spawn(process.execPath, [path.join(ROOT, "node_modules", "next", "dist", "bin", "next"), "dev", "--port", String(APP_PORT)], {
    cwd: APP_DIR,
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });
  children.push(next);
  next.stdout.on("data", (d) => (out.write(d), process.stdout.write(d)));
  next.stderr.on("data", (d) => (out.write(d), process.stderr.write(d)));
  next.on("exit", (code) => !stopping && (log(`next dev exited (${code})`), stop(1)));
  // Global teardown stops these if Playwright's own shutdown missed them.
  writeFileSync(PIDS, JSON.stringify([process.pid, db.pid, next.pid]));
}

main().catch((err) => {
  console.error(`[e2e] ${err instanceof Error ? err.message : err}`);
  stop(1);
});
