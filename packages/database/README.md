# @bms-carvolf/database (read-only copy)

The CVBMS Postgres schema (Drizzle), its migrations and the tenant-scoping helpers, as used by CarVolf-API. Server code only (`server-only` guards `scope.ts`).

**This package is a copy. [CarVolf/BMS-CarVolf](https://github.com/CarVolf/BMS-CarVolf) owns the schema and migrations**, and its garage deploy applies them to production. Never generate, write or apply a migration from this repository. It has no `db:generate` or `db:migrate` script on purpose. The only database this repository migrates is CI's throwaway Postgres.

| Import | What |
|---|---|
| `@bms-carvolf/database/schema` | Every table and enum (one file per domain in `src/schema`) |
| `@bms-carvolf/database/scope` | `inGarage` / `liveInGarage`: every operational query filters by the caller's `garageId` |
| `@bms-carvolf/database/id` | `uuidv7()` |
| `@bms-carvolf/database/health` | Database health check |
| `@bms-carvolf/database/drizzle-config` | Drizzle config, used only by CI to migrate its test database |
| `@bms-carvolf/database/migrations-journal` | Migration journal, read by `@bms-carvolf/core`'s backup format |

## When the schema changes

1. Make and merge the change in BMS-CarVolf (`packages/database`: edit `src/schema`, `pnpm db:generate`, commit the SQL).
2. Let BMS-CarVolf's garage deploy migrate production.
3. Copy BMS-CarVolf's `packages/database/src` and `packages/database/drizzle` here unchanged, adapt the API code to the new schema, and open a pull request. CI checks the copied migration history (`db:check`) and runs the tests against it.

Deploy the API only after production has the new migration, or the API will query columns that don't exist yet.
