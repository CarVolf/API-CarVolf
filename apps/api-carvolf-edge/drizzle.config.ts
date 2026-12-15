import { defineConfig } from "drizzle-kit";

/*
 * D1 migrations. `pnpm db:generate` regenerates src/db/schema from packages/database, then writes
 * SQL into migrations/, which `wrangler d1 migrations apply` reads. Never hand-edit an applied one.
 */
export default defineConfig({
  schema: "./src/db/schema/index.ts",
  out: "./migrations",
  dialect: "sqlite",
  casing: "snake_case",
  strict: true,
});
