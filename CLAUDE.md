# BMS-CarVolf: working notes for Claude

- pnpm workspace + Turborepo. Install with `pnpm install` at the root (run `corepack enable` once if `pnpm` is missing; until then use `corepack pnpm`); run app scripts inside `apps/<app>` or with `corepack pnpm --filter <package> <script>`. Never add a package-lock.json.
- Before editing an app, read its own rules: `apps/garage/CLAUDE.md` or `apps/volfconsole/CLAUDE.md` (guards, `garageId` scoping, stock, money, forms, motion). They apply unchanged inside the monorepo.
- Load the `taste` skill (`.claude/skills/taste`) before UI, copy, docs or commit text.
- Shared code is still duplicated between the apps until phase 3 of `docs/architecture/adr/0001-monorepo-and-modular-monolith.md` lands. Until then, a change to `src/server/auth`, `src/lib/access.ts`, `src/lib/surface.ts`, `src/config` or the UI kit starts in `apps/garage` and is ported to `apps/volfconsole` in the same commit.
- Schema and migrations live only in `packages/database` (`@bms-carvolf/database/schema`, `/scope`, `/id`). Edit `src/schema`, run `pnpm db:generate`, commit the SQL; never hand-edit an applied migration. CI fails if the schema and migrations disagree.
- Authorization changes follow `docs/security/rbac-permission-matrix.md`; update it in the same change.
- Every new dependency goes into the app that imports it (pnpm will not hoist an undeclared one). Exact parity pins live in root `package.json` → `pnpm.overrides`.
- `main` is production (Vercel), `pre-production` is testing (Netlify). Never push without asking.
