# BMS-CarVolf

CarVolf Business Management System. One repository, two independently deployed apps, shared packages.

| Path | Package | What | Production |
|---|---|---|---|
| `apps/garage` | `cvbms-garage` | CVBMS Garage, the garage ERP. Its production deploy applies database migrations. | garage.carvolf.com (Vercel) |
| `apps/volfconsole` | `cvbms-volfconsole` | CVBMS VolfConsole, the platform console for CarVolf staff | volfconsole.carvolf.com (Vercel) |
| `packages/database` | `@bms-carvolf/database` | Schema, migrations, tenant scoping (see its README) | n/a |
| `packages/config` | `@bms-carvolf/config` | Modules, rights, plan defaults, role templates, navigation, platform areas | n/a |
| `packages/authorization` | `@bms-carvolf/authorization` | Pure access rules (`can`, role rights ∩ garage modules) and app-surface rules | n/a |
| `packages/ui` | `@bms-carvolf/ui` | CarVolf UI kit (Ghost-UI on Base UI / Radix), hooks, module icons | n/a |
| `packages/design-tokens` | `@bms-carvolf/design-tokens` | Colours (brand #1C70D4 / #FF1619), component slot styles, data-* variants | n/a |
| `packages/utils` | `@bms-carvolf/utils` | Framework-free helpers (formatting) | n/a |
| `infrastructure/scripts` | n/a | Deploy helpers shared by both apps | n/a |
| `docs/` | n/a | Monorepo-level architecture and security docs; app docs stay in `apps/*/docs` | n/a |

## Setup

Node 24 (`.nvmrc`) and pnpm through Corepack. Turn on Corepack once per machine so `pnpm` (and Turborepo, which needs it) is on your PATH:

```bash
corepack enable
```

```bash
pnpm install
```

Run the apps. The garage app hosts the local database; see `apps/garage/README.md`:

```bash
pnpm dev:garage
```

```bash
pnpm dev:volfconsole
```

Check everything (typecheck, lint, tests, design rules) across both apps:

```bash
pnpm check
```

Branches: `development` deploys to Netlify (testing and staging, its own database); `main` deploys to Vercel (production). Work goes to `development` first and reaches `main` by merge. Each app rebuilds only when its folder, a shared package or the workspace files change (`infrastructure/scripts/app-changed.sh`).

## Read first

- `docs/architecture/adr/0001-monorepo-and-modular-monolith.md` covers the current state, the decision and the phase plan.
- `docs/security/rbac-permission-matrix.md` lists roles, rights and scopes, plus the open security gaps.
- `apps/garage/CLAUDE.md` and `apps/volfconsole/CLAUDE.md` hold each app's non-negotiable rules.
