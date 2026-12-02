# BMS-CarVolf: working notes for Claude

- pnpm workspace + Turborepo. Install with `pnpm install` at the root (run `corepack enable` once if `pnpm` is missing; until then use `corepack pnpm`); run app scripts inside `apps/<app>` or with `corepack pnpm --filter <package> <script>`. Never add a package-lock.json.
- Before editing an app, read its own rules: `apps/garage/CLAUDE.md` or `apps/volfconsole/CLAUDE.md` (guards, `garageId` scoping, stock, money, forms, motion). They apply unchanged inside the monorepo.
- Load the `taste` skill (`.claude/skills/taste`) before UI, copy, docs or commit text.
- Shared code lives in `packages/` (see the table in README.md); import it as `@bms-carvolf/<package>/<entry>`, never by relative path, and never use the `@/` alias inside a package. A new UI component is a new file in `packages/ui/src` plus an entry in that package's `exports`.
- Still copied between the apps (ADR 0001 lists them): `src/server/auth`, `src/app/globals.css`, `src/config/status.ts`, and the layout, forms and data-table components. A change there starts in `apps/garage` and is ported to `apps/volfconsole` in the same commit.
- Tests for shared code live in the package (`packages/<name>/test`, `pnpm --filter @bms-carvolf/<name> test`).
- Schema and migrations live only in `packages/database` (`@bms-carvolf/database/schema`, `/scope`, `/id`). Edit `src/schema`, run `pnpm db:generate`, commit the SQL; never hand-edit an applied migration. CI fails if the schema and migrations disagree.
- Authorization changes follow `docs/security/rbac-permission-matrix.md`; update it in the same change.
- Every new dependency goes into the app that imports it (pnpm will not hoist an undeclared one). Exact parity pins live in root `package.json` → `pnpm.overrides`.
- Two environments: `main` is production (Vercel only), `development` is testing and staging (Netlify only). Commit and push to `development` first, test on Netlify, then merge into `main` to release. Never push `main` without asking.
- Neon: `neon.ts` declares Postgres only (Better Auth stays; Neon Auth is off). `.neon` (gitignored, run `neon link` once) pins the development database branch `pre-production`. Run Neon CLI commands with `--no-env-pull` so they never overwrite the apps' `.env.local`, and never `neon checkout main` or `neon env pull` from production.
