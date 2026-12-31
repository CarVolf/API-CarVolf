# ADR 0002: CarVolf-API in its own repository

- **Status:** Accepted, 18 Dec 2026
- **Supersedes:** the single-repository part of ADR 0001, for `apps/api-carvolf` only

## Context

ADR 0001 put the garage app, the console and CarVolf-API in one pnpm monorepo. Over 15–18 Dec 2026, two GitHub repositories held full copies of that monorepo, `CarVolf/BMS-CarVolf` and `CarVolf/API-CarVolf`, and they drifted apart: API work landed in one, garage work and migration 0048 in the other. They were reconciled in CarVolf/BMS-CarVolf#6.

The owner wants the API to live as its own, fully independent repository, like the Android apps.

## Decision

- **CarVolf/API-CarVolf** holds only `apps/api-carvolf`, plus its own copies of the server packages it imports: `core`, `database`, `authorization`, `config` and `utils`. The repository keeps its history; the other apps were removed in an ordinary commit.
- **CarVolf/BMS-CarVolf** stays the monorepo of record for the garage and console apps and **owns the database schema and migrations**. Its garage deploy migrates production.
- Here, `packages/database` is a **read-only copy**. It has no `db:generate` or `db:migrate`; CI migrates only its own throwaway Postgres.
- Vercel project `api-carvolf` keeps deploying from this repository's `main`, with the same root directory (`apps/api-carvolf`).

## Consequences

- **Copies drift.** A fix in `packages/core` has to be made in both repositories. Each change should say whether the other repository needs it.
- **Schema changes are ordered.** Change and migrate in BMS-CarVolf first, copy `packages/database` here, then deploy the API. Deploying the API first breaks queries on columns that don't exist yet.
- **No cross-repo builds.** Nothing is published or shared at build time; each repository installs, tests and deploys alone.
- **Alternative not taken:** publishing the shared packages as private, versioned npm packages consumed by both repositories. It avoids drift, but every shared change needs a publish and a version bump. Revisit if drift becomes costly.

## The web apps' file routes (31 Dec 2026)

The downloads, uploads and files beside BMS-CarVolf's web pages are served here, as `/api/files/<page path>` (`src/app/api/files`).

- **Addresses don't change.** Browsers still open `/customers/export`; the web app forwards it to `/garage/api/files/customers/export` (or `/console/...`) by the `FILE_ROUTES` list in its `next.config.ts`.
- **Same access rules.** The API's proxy applies the page's own rules (`pagePath` in `src/proxy.ts`): console files are 404 on the garage app, and garage files on the console need support mode. Each route still checks the person's right, limits the rate and writes the activity log.
- **The cost: a list and its CSV now run on two copies of the same query.** The page uses BMS-CarVolf's `packages/core`, the download API-CarVolf's. A change to a list's filters, columns or totals must be made in both, or the file stops matching the screen. The monthly register (`features/attendance/register.ts`) is kept identical in both.
- **Release order:** API-CarVolf first, then BMS-CarVolf. The other way round, every download fails until the API is deployed.
