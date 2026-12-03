import path from "node:path";

/*
 * Shared constants for the isolated E2E environment. Nothing here points at the developer's
 * database (:5433) or dev server (:6000).
 */

export const ROOT = path.resolve(__dirname, "../..");
export const E2E_DIR = path.join(ROOT, ".data", "e2e");
export const DB_PORT = Number(process.env.E2E_DB_PORT ?? 5434);
export const APP_PORT = Number(process.env.E2E_APP_PORT ?? 3100);
export const BASE_URL = `http://localhost:${APP_PORT}`;
export const DATABASE_URL = `postgres://postgres:postgres@127.0.0.1:${DB_PORT}/postgres`;
/** Server output of the E2E app, for debugging failed runs. */
export const SERVER_LOG = path.join(E2E_DIR, "server.log");
export const AUTH_DIR = path.join(E2E_DIR, "auth");
