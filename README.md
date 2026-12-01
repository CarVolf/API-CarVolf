# BMS-CarVolf

CarVolf Business Management System. One repository, two independently deployed apps, shared packages.

| Path | Package | What | Production |
|---|---|---|---|
| `apps/garage` | `cvbms-garage` | CVBMS Garage, the garage ERP. Owns the database schema and migrations (until phase 2 moves them to `packages/database`). | garage.carvolf.com (Vercel) |
| `apps/volfconsole` | `cvbms-volfconsole` | CVBMS VolfConsole, the platform console for CarVolf staff | volfconsole.carvolf.com (Vercel) |
| `packages/*` | `@bms-carvolf/*` | Shared code (being extracted, see ADR 0001) | n/a |
| `infrastructure/scripts` | n/a | Deploy helpers shared by both apps | n/a |
| `docs/` | n/a | Monorepo-level architecture and security docs; app docs stay in `apps/*/docs` | n/a |

## Setup

Node 24 (`.nvmrc`), pnpm via Corepack:

```bash
corepack pnpm install
```

Run the apps. The garage app hosts the local database; see `apps/garage/README.md`:

```bash
corepack pnpm dev:garage
```

```bash
corepack pnpm dev:volfconsole
```

Check everything (typecheck, lint, tests, design rules) across both apps:

```bash
corepack pnpm check
```

Branches: `pre-production` deploys to Netlify (testing, pre-production Neon branch); `main` deploys to Vercel (production). Each app rebuilds only when its folder, a shared package or the workspace files change (`infrastructure/scripts/app-changed.sh`).

## Read first

- `docs/architecture/adr/0001-monorepo-and-modular-monolith.md` covers the current state, the decision and the phase plan.
- `docs/security/rbac-permission-matrix.md` lists roles, rights and scopes, plus the open security gaps.
- `apps/garage/CLAUDE.md` and `apps/volfconsole/CLAUDE.md` hold each app's non-negotiable rules.
