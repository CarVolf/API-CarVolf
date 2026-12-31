# API-CarVolf

CarVolf-API: every `/api/*` endpoint of the CarVolf Business Management System, as its own Next.js app. That covers mobile `/api/v1`, console `/api/console/v1`, auth, notifications, backups, crons and health. One deployment serves both web apps (`APP_SURFACE=api`); CVBMS Garage and VolfConsole forward `/api/*` to it (`API_ORIGIN`) under `/garage` or `/console`.

The web apps and the database schema live in [CarVolf/BMS-CarVolf](https://github.com/CarVolf/BMS-CarVolf). This repository was split out of it on 18 Dec 2026 (ADR 0002). It is independent: it carries its own copies of the server packages it uses, and nothing here is shared with BMS-CarVolf at build time.

## What's in the repository

| Path | Package | What |
|---|---|---|
| `apps/api-carvolf` | `api-carvolf` | The API: route handlers only, over `packages/core`. Vercel project `api-carvolf` (region `sin1`, owns the crons); see `docs/deployment/api-carvolf-on-vercel.md` |
| `packages/core` | `@bms-carvolf/core` | Server code: features (actions, queries, schemas, services), auth, db, API helpers, env, lib, config. Import `@bms-carvolf/core/<path>` |
| `packages/database` | `@bms-carvolf/database` | **Read-only copy** of the schema and migrations; BMS-CarVolf owns them (see its README) |
| `packages/config` | `@bms-carvolf/config` | Modules, rights, plan defaults, role templates, navigation, platform areas |
| `packages/authorization` | `@bms-carvolf/authorization` | Pure access rules (`can`, role rights ∩ garage modules) and app-surface rules |
| `packages/utils` | `@bms-carvolf/utils` | Framework-free helpers (formatting, images) |
| `infrastructure/scripts/app-changed.sh` | n/a | Used by the Vercel ignore-build step |

## Stack

Next.js 16 (App Router, Cache Components), TypeScript, Drizzle ORM on PostgreSQL (Neon in production), Better Auth, Vercel Blob, Sentry, Vitest. pnpm 9 workspace with Turborepo, Node 24 (`.nvmrc`).

## Local development

1. Turn on Corepack once per machine (`corepack enable`), then install:

   ```bash
   pnpm install
   ```

2. Create the env file; the comments in `.env.example` explain every variable:

   ```bash
   cp apps/api-carvolf/.env.example apps/api-carvolf/.env.local
   ```

   For `DATABASE_URL`, use a local, already-migrated database, such as the garage app's PGlite from BMS-CarVolf (`pnpm --filter garage-carvolf db:local`, then its `db:migrate` and `db:seed`). This repository never migrates a database you point it at.

3. Run it on http://localhost:6003:

   ```bash
   pnpm dev
   ```

## Scripts

| Script | Purpose |
|---|---|
| `pnpm dev` | Run the API |
| `pnpm build` | Build |
| `pnpm check` | Typecheck, lint and tests across the workspace |
| `pnpm typecheck` / `lint` / `test` | One check at a time |
| `pnpm --filter api-carvolf openapi:export` | Regenerate `apps/api-carvolf/openapi.json` |

Postgres integration tests run when `TEST_DATABASE_URL` is set. Point it at a throwaway database, never at your dev or production database.

## Branches, CI and deployment

- `main` is the only deployed branch. Work on a branch, open a pull request into `main` and merge it to release. Vercel skips every other build (`apps/api-carvolf/scripts/ignore-build.sh`).
- CI (`.github/workflows/ci.yml`) runs the API against a throwaway Postgres 17: typecheck, lint, test-database migration, tests and a production build. It also runs the package tests, the migration history check and a dependency audit.
- Secrets are set by a person in the Vercel project, never committed and never by an AI agent.

## Database schema changes

The schema belongs to BMS-CarVolf, and its garage deploy migrates production. A change lands there first. Then copy `packages/database` across, adapt the API and deploy it, after production has the migration. See `packages/database/README.md`.

## Read first

- `docs/architecture/adr/0002-api-carvolf-own-repository.md`: why and how the API was split out.
- `docs/security/rbac-permission-matrix.md`: roles, rights and scopes.
- `docs/architecture/mobile-api-v1.md` and `docs/architecture/console-mobile-api.md`: the mobile and console API contracts.
- `docs/architecture/customer-api-v1.md`: the customer website's and app's API (off, not released).
- `apps/api-carvolf/CLAUDE.md`: the app's rules.
