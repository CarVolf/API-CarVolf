# API-CarVolf: working notes for Claude

- This repository is CarVolf-API only (`apps/api-carvolf`), split out of CarVolf/BMS-CarVolf on 18 Dec 2026 (`docs/architecture/adr/0002-api-carvolf-own-repository.md`). The garage and console web apps live in BMS-CarVolf.
- pnpm workspace + Turborepo. Install with `pnpm install` at the root (run `corepack enable` once if `pnpm` is missing; until then use `corepack pnpm`). Never add a package-lock.json. `pnpm check` runs typecheck, lint and tests.
- Before editing the app, read `apps/api-carvolf/CLAUDE.md`.
- Load the `taste` skill (`.claude/skills/taste`) before copy, docs or commit text.
- Shared server code lives in `packages/` (core, database, authorization, config, utils), as this repository's own copies. Import it as `@bms-carvolf/<package>/<entry>`, never by relative path, and never use the `@/` alias inside a package. Tests for package code live in the package (`packages/<name>/test`).
- **The database schema and migrations belong to BMS-CarVolf.** `packages/database` here is a read-only copy: never edit `src/schema` or `drizzle/` except to copy them across from BMS-CarVolf, never run `drizzle-kit generate` or `migrate` against any database but CI's or a throwaway one, and never point a migration at production. Deploy an API change that needs a new column only after BMS-CarVolf's garage deploy has migrated production.
- Authorization changes follow `docs/security/rbac-permission-matrix.md`; update it in the same change, and tell the user when BMS-CarVolf needs the same change.
- Every new dependency goes into the package that imports it (pnpm will not hoist an undeclared one). Exact parity pins live in root `package.json` → `pnpm.overrides`.
- Deploy only from `main` (production, Vercel project `api-carvolf`, team `xcarvolf`, region `sin1`, owns the crons; `docs/deployment/api-carvolf-on-vercel.md`). Work on a branch, test locally and in CI, then open a pull request into `main`; merging it releases. Never push `main` without asking.
- Production database: Neon project `quiet-cherry-82250960` (`db-carvolf`, Singapore). `api-carvolf` has one hand-set Production `DATABASE_URL`, the pooled string. After a database switch, BMS-CarVolf's garage deploys first (its build migrates), then console, then this API.
- Secrets are set by a person in Vercel, never committed and never by Claude.
