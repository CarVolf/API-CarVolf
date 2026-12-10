# carvolf-api-cf

The CarVolf API on **Cloudflare Workers** (Hono) with a **D1** (SQLite) database.

This is groundwork. The database schema (96 tables) and the Worker shell are here; the business
endpoints are not. Production still runs on Vercel + Neon Postgres (`apps/carvolf-api`), and nothing
here touches it.

## Layout

| Path | What |
|---|---|
| `src/index.ts` | Worker entry (Hono). `GET /api/health` only, for now. |
| `src/db/client.ts` | Drizzle over the `DB` binding. |
| `src/db/pg-shim.ts` | Maps the `drizzle-orm/pg-core` names onto SQLite types. |
| `src/db/schema/*` | **Generated.** Do not edit. |
| `scripts/sync-schema.mjs` | Generates `src/db/schema` from `packages/database/src/schema`. |
| `migrations/` | D1 SQL migrations (drizzle-kit), applied by wrangler. |
| `wrangler.jsonc` | Worker and D1 binding config. |

## One schema, two databases

`packages/database/src/schema` stays the only place the schema is edited. To change it:

1. Edit `packages/database/src/schema` and run `pnpm db:generate` at the root (Postgres migration).
2. Run `pnpm --filter carvolf-api-cf db:generate` (regenerates `src/db/schema` and writes the D1 migration).
3. Commit both migrations.

`pnpm --filter carvolf-api-cf lint` and the tests fail if `src/db/schema` is stale. The sync also fails
on any Postgres-only construct it has no rewrite for, so a new pg feature cannot slip into D1 unnoticed.

### Type mapping

| Postgres | D1 | Note |
|---|---|---|
| `uuid`, `text`, `date` | TEXT | Dates stay `YYYY-MM-DD`. |
| `timestamptz` | INTEGER (epoch ms) | Read as `Date`. Default is `unixepoch('subsec') * 1000`. |
| `boolean` | INTEGER 0/1 | Read as boolean. |
| `jsonb`, `text[]` | TEXT (JSON) | `->>` still works in SQL. No GIN indexes. |
| `smallint`/`integer`/`bigint` | INTEGER | Money in paise fits in 2^53. |
| `numeric(14,3)` | NUMERIC | Read as string, like pg. **Precision is not enforced.** |
| `bytea` | BLOB | |
| `pgEnum` | TEXT | **The database doesn't reject unknown values.** Only Drizzle types and Zod do. |
| `~` regex CHECK | `GLOB` | Hex colour check only. |
| index `DESC NULLS FIRST` | `DESC` | SQLite already sorts NULLs first. |

## Run locally

```bash
pnpm --filter carvolf-api-cf db:migrate:local
pnpm --filter carvolf-api-cf dev   # http://localhost:6004/api/health
pnpm --filter carvolf-api-cf test
```

## First deploy (a person does this; it creates Cloudflare resources)

1. Run `npx wrangler login`.
2. Run `npx wrangler d1 create carvolf`, then paste the printed `database_id` into `wrangler.jsonc`.
3. Run `pnpm --filter carvolf-api-cf db:migrate:remote`.
4. Run `pnpm --filter carvolf-api-cf deploy`.

## Before this can replace the Postgres API

- **Transactions.** D1 has no interactive transactions and no `SELECT ... FOR UPDATE`.
  `packages/core` uses `db.transaction` 179 times and row locks 62 times, mostly for stock, money
  and document numbering. Each one has to be rewritten as a single `db.batch([...])` with
  conditional writes (`UPDATE ... WHERE stock >= n`) and checked by row counts. This is the bulk of
  the work, and it is correctness-critical.
- **Auth.** Better Auth needs a D1 adapter and the session tables here. No route may read garage data
  until auth and `garageId` scoping are in place.
- **Reference data.** The seed migrations in `packages/database/drizzle` (facilities, fuel and
  transmission masters, starter inventory, plan add-ons) are Postgres SQL and were not ported.
  They come over with the data migration.
- **Data migration.** Export from Neon `production` and import into D1, with a freeze, a row-count
  and checksum comparison, and Neon kept as the rollback. Confirm this as a separate step first.
- **Node-only code.** `sharp`, `pg` and `@vercel/blob` do not run on Workers. The Workers equivalents
  are Cloudflare Images and R2.
- **Limits.** D1 allows 10 GB per database and runs one writer per database. Check this against
  production size and write load.
