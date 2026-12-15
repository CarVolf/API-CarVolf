import { drizzle } from "drizzle-orm/d1";
import * as schema from "./schema";

/**
 * Drizzle over the D1 binding. Same snake_case casing as the Postgres client.
 *
 * D1 has no interactive transactions (no BEGIN/COMMIT, no SELECT ... FOR UPDATE). Writes that must
 * be atomic go through `db.batch([...])`, which runs as one transaction; reads made to decide a
 * write must be re-checked inside the batch (conditional UPDATE ... WHERE, CHECK constraints).
 */
export function db(d1: D1Database) {
  return drizzle(d1, { schema, casing: "snake_case" });
}

export type Db = ReturnType<typeof db>;
