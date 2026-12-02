# @bms-carvolf/database

The CVBMS Postgres schema (Drizzle), its migrations, and the tenant-scoping helpers. Used by both apps; server code only (`server-only` guards `scope.ts`).

| Import | What |
|---|---|
| `@bms-carvolf/database/schema` | Every table and enum (one file per domain in `src/schema`; see `apps/garage/docs/architecture/data-model.md`) |
| `@bms-carvolf/database/scope` | `inGarage` / `liveInGarage`: every operational query filters by the caller's `garageId` |
| `@bms-carvolf/database/id` | `uuidv7()` |
| `@bms-carvolf/database/drizzle-config` | The Drizzle config each app re-exports |

The connection (`db`), transaction types and document numbering stay in each app's `src/server/db` for now (they depend on app env and libs; see ADR 0001 phase 3).

## Schema changes

1. Edit `src/schema/*`.
2. Generate the migration from the repo root and commit the SQL in `drizzle/`:

   ```bash
   corepack pnpm db:generate
   ```

3. Run both apps' tests. Production applies new migrations on the garage deploy only (`apps/garage/scripts/vercel-migrate.sh`); VolfConsole never migrates.

Never edit a migration that has been applied anywhere. Never drop or rewrite a production table without an approved plan and a verified backup (`apps/garage/docs/operations/runbook.md`).
