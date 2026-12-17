# api-carvolf-edge

The CarVolf API on **Cloudflare Workers** (Hono) with a **D1** (SQLite) database.

This is groundwork. The database schema (96 tables) and the Worker shell are here; the business
endpoints are not. Production still runs on Vercel + Neon Postgres (`apps/api-carvolf`), and nothing
here touches it.

## Layout

| Path | What |
|---|---|
| `src/index.ts` | Worker entry (Hono): `GET /api/health`, and mounts the routes below. |
| `src/routes/reference.ts` | Public, read-only reference data: `GET /api/v1/states`, `GET /api/v1/plans`. |
| `src/db/client.ts` | Drizzle over the `DB` binding. |
| `src/db/pg-shim.ts` | Maps the `drizzle-orm/pg-core` names onto SQLite types. |
| `src/db/schema/*` | **Generated.** Do not edit. |
| `scripts/sync-schema.mjs` | Generates `src/db/schema` from `packages/database/src/schema`. |
| `scripts/classify-transactions.mjs` | Lists core's transactions by D1 port bucket (ADR 0002). |
| `migrations/` | D1 SQL migrations (drizzle-kit), applied by wrangler. |
| `seed/reference-data.sql` | **Generated.** Platform reference data for a fresh database, parents first (see Local database). |
| `scripts/copy-from-postgres.ts` | Copies tables from Postgres into the local D1 through both schemas, and checks counts and checksums. |
| `wrangler.jsonc` | Worker and D1 binding config. |
| `spikes/`, `wrangler.spike-*.jsonc` | Phase 0 spike Workers (ADR 0002 §11). Local only; never deployed. |

## One schema, two databases

`packages/database/src/schema` stays the only place the schema is edited. To change it:

1. Edit `packages/database/src/schema` and run `pnpm db:generate` at the root (Postgres migration).
2. Run `pnpm --filter api-carvolf-edge db:generate` (regenerates `src/db/schema` and writes the D1 migration).
3. Commit both migrations.

`pnpm --filter api-carvolf-edge lint` and the tests fail if `src/db/schema` is stale. The sync also fails
on any Postgres-only construct it has no rewrite for, so a new pg feature cannot slip into D1 unnoticed.

### Type mapping

| Postgres | D1 | Note |
|---|---|---|
| `uuid`, `text`, `date` | TEXT | Dates stay `YYYY-MM-DD`. |
| `timestamptz` | INTEGER (epoch ms) | Read as `Date`. Default is `unixepoch('subsec') * 1000`. |
| `boolean` | INTEGER 0/1 | Read as boolean. |
| `jsonb`, `text[]` | TEXT (JSON) | `->>` still works in SQL. No GIN indexes. |
| `smallint`/`integer`/`bigint` | INTEGER | Money in paise fits in 2^53. |
| `numeric(14,3)` | INTEGER thousandths | Read and written as decimal strings ("1.5"). SQLite NUMERIC would store REAL. In raw SQL, compare in thousandths. |
| `bytea` | BLOB | |
| `pgEnum` | TEXT | **The database doesn't reject unknown values.** Only Drizzle types and Zod do. |
| `~` regex CHECK | `GLOB` | Hex colour check only. |
| index `DESC NULLS FIRST` | `DESC` | SQLite already sorts NULLs first. |

## Run locally

```bash
pnpm --filter api-carvolf-edge db:migrate:local
pnpm --filter api-carvolf-edge dev   # http://localhost:6004/api/health
pnpm --filter api-carvolf-edge test
pnpm --filter api-carvolf-edge test:spikes   # phase 0 spikes (ADR 0002 §11); slower
```

## Local database

The local D1 database is what `wrangler dev` uses. It lives in `.wrangler/state`, which git
ignores, so it stays on this machine. It has the full schema (96 tables) and the platform
reference data: 36 states and UTs, 228 cities, 4 plans, 36 makes, 261 models, 650 variants, 6
service categories, 48 services, the parts taxonomy and 186 starter inventory items. It has no
garages and no users.

To build it on an empty local database (`db:seed:local` refuses to run twice: the rows are already there):

```bash
pnpm --filter api-carvolf-edge db:migrate:local
pnpm --filter api-carvolf-edge db:seed:local
```

To start over, stop `pnpm dev` first, then run the line below. It deletes the local database
(`.wrangler/state/v3/d1`), including anything you added to it, and rebuilds it:

```bash
pnpm --filter api-carvolf-edge db:reset:local
```

`seed/reference-data.sql` is generated from the Postgres seed (`apps/garage/scripts/seed.ts`, with
no demo users). When that data changes, rebuild the file:

1. Seed an empty Postgres with `db:seed`, then run
   `SOURCE_DATABASE_URL=… pnpm --filter api-carvolf-edge db:copy-reference --replace --export-sql seed/reference-data.sql`.
2. The copier refuses a target that already has rows unless you pass `--replace`. It only writes to
   the local D1.
3. A test (`test/migrations.test.ts`) loads the file onto fresh migrations with foreign keys
   enforced.

## Hosting the database on Cloudflare (a person does this)

This creates resources in your Cloudflare account, so run it yourself:

1. `npx wrangler login`
2. `npx wrangler d1 create carvolf --location apac`, then paste the printed `database_id` into
   `wrangler.jsonc`.
3. `pnpm --filter api-carvolf-edge db:migrate:remote`
4. `npx wrangler d1 execute carvolf --remote --file seed/reference-data.sql`
5. `pnpm --filter api-carvolf-edge deploy`, which serves only `/api/health` until auth exists (ADR 0002).

Steps 3 and 4 were rehearsed on a throwaway local copy: 271 statements, then 1,619 rows. Garage
data from Neon is a separate move (ADR 0002 phase 5), and the reference data here never includes it.

## Before this can replace the Postgres API

The full plan is `docs/architecture/adr/0002-d1-port-plan.md`. In short:

- **Transactions.** D1 has no interactive transactions and no `SELECT ... FOR UPDATE`.
  `packages/core` has 178 transactions, and 115 of them reach a row lock, an advisory lock, stock or
  numbering. The plan is to serialise each garage's writes in a Durable Object and commit one
  guarded `db.batch([...])`. Run `node scripts/classify-transactions.mjs` for the current list.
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
