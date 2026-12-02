import path from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

// The env of whichever app runs drizzle-kit (its working directory). Loaded here, not in the app's
// drizzle.config.ts: that file only re-exports this one, and ES re-exports run before its own code.
config({ path: [".env.local", ".env"], quiet: true });

/*
 * The one Drizzle config. Apps re-export it from their own drizzle.config.ts (after loading their
 * env files), so `drizzle-kit migrate` run inside apps/garage, by CI or by the deploy scripts,
 * always applies these migrations. drizzle-kit resolves paths against the working directory (the
 * app, or this package) and some commands reject absolute ones, so paths are made relative to it.
 *
 * Schema changes: edit src/schema/*, then `pnpm db:generate` (root) and commit the SQL in drizzle/.
 */
const here = typeof __dirname !== "undefined" ? __dirname : path.dirname(fileURLToPath(import.meta.url));

const fromCwd = (p: string) => path.relative(process.cwd(), path.join(here, p)) || ".";

export default defineConfig({
  schema: fromCwd("src/schema/index.ts"),
  out: fromCwd("drizzle"),
  dialect: "postgresql",
  casing: "snake_case",
  dbCredentials: { url: process.env.DATABASE_URL! },
  strict: true,
});
