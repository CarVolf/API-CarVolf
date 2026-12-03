# Phase 6: moving deployments to BMS-CarVolf

Status: **superseded 2026-12-02.** On the owner's decision the old Vercel projects (`carvolf-bos`, `carvolf-console`, `bms-carvolf`) and Neon projects (`carvolf-crm-db`, `neon-apricot-island`) were deleted without a data migration, after a logical backup to the owner's machine (`~/CarVolf-backups/2026-12-02-before-delete`). Production now runs from `BMS-CarVolf` `main` on Vercel `cvbms-garage` / `cvbms-volfconsole` with a new, empty Neon project `bms-carvolf`; development runs on Netlify from `development`. The rest of this page is the original plan, kept for the record.

Production (Vercel) and testing (Netlify, formerly pre-production, later the `development` branch, renamed `staging` on 3 Dec 2026) still build from the old repositories
`CarVolf/CVBMS-Garage` and `CarVolf/CVBMS-VolfConsole`. This moves both to the monorepo
`CarVolf/BMS-CarVolf` without changing what users see, with a rollback at every step.

## Where things stand

| | Today | After phase 6 |
|---|---|---|
| garage.carvolf.com | Vercel `carvolf-bos`, from `CVBMS-Garage` `main`, root `/` | Vercel `cvbms-garage`, from `BMS-CarVolf` `main`, root `apps/garage` |
| volfconsole.carvolf.com | Vercel `carvolf-console`, from `CVBMS-Garage` `main`, root `/`, `APP_SURFACE=console` | Vercel `cvbms-volfconsole`, from `BMS-CarVolf` `main`, **root `apps/garage`**, `APP_SURFACE=console` (see "Console source" below) |
| Development | Netlify `carvolf-preprod-garage` / `carvolf-preprod-console`, from `CVBMS-Garage`, not linked to GitHub | Netlify `carvolf-dev-garage` / `carvolf-dev-console`, from `BMS-CarVolf` `development`, base `apps/garage` |
| `bms-carvolf` (Vercel, team `carvolf`) | Connected to `BMS-CarVolf` at the repo root; every push to `main` tries a production build and fails (no app at the root) | Reused as `cvbms-garage`, or deleted |

Production currently serves commit `928f33b` from `CVBMS-Garage` (checked 2026-12-02 via `/api/health`).

### Console source

`apps/volfconsole` is not ready to serve volfconsole.carvolf.com: it has no Owner Emails or Console
Settings pages, its Open Garage is switched off (`SUPPORT_HANDOVER_READY = false`), and it lacks
the console commits made in the garage repository after the split (phase 4 of ADR 0001). So the
console project builds `apps/garage` with `APP_SURFACE=console`, exactly as `carvolf-console` builds
`CVBMS-Garage` today. Everything from phase 5 (two-step sign-in, support grants, separate
sessions) works that way. Switching the console project to `apps/volfconsole` is a later, separate
step, after phase 4.

## What changes for users at cut-over

- Everyone is signed out once (new session cookies and keys, G1).
- Console admins set up two-step sign-in at their first sign-in (G11). Tell them beforehand to
  install an authenticator app and to keep their backup codes.
- Four database migrations apply on the first production build of `cvbms-garage`:
  `0025_session_app`, `0026_security_event`, `0027_two_factor`, `0028_support_grant`. All are
  additive (new tables, new nullable or defaulted columns). The old code keeps working against the
  new schema, which is what makes rollback safe.

## Steps

Each step names who does it. "You" means someone with the Vercel, Netlify, Neon or GitHub login;
Claude can't sign in to those dashboards from this machine.

### 0. Decisions and access (you)

1. Vercel team `carvolf`: add the GitHub user `iSufiyanSaifi` as a member, or make commits as
   `CarVolf`. Otherwise Vercel blocks deployments of commits authored by `iSufiyanSaifi` ("Git author
   must have access to the project").
2. Decide on `bms-carvolf`: reconfigure it as `cvbms-garage` (rename, root `apps/garage`), or delete it
   and create `cvbms-garage` fresh. Until then, merges to `main` keep triggering failed builds
   (harmless, they don't touch the domains).
3. Netlify: install the Netlify GitHub app for the `CarVolf` account so Netlify can read
   `BMS-CarVolf` (the current testing sites were deployed from this machine, not GitHub).
4. Generate one `LINK_SIGNING_SECRET` (`openssl rand -base64 32`) to set in both production projects
   (G8). Optional, recommended.

### 1. Development on Netlify (you set up, then test together)

Settings for both sites (new, or the existing ones relinked):

| | `carvolf-dev-garage` | `carvolf-dev-console` |
|---|---|---|
| Repository / branch | `CarVolf/BMS-CarVolf`, `development` | same |
| Base directory | `apps/garage` | `apps/garage` |
| Build command / ignore / publish | from `apps/garage/netlify.toml` (no override) | same |
| `APP_SURFACE` | `garage` | `console` |
| `CARVOLF_DEPLOY` | `development` | `development` |
| Database | the development database, Neon branch `pre-production` (`DATABASE_URL`, `DATABASE_URL_UNPOOLED`), never production | same |
| `BETTER_AUTH_URL` | this site's URL | this site's URL |
| `GARAGE_APP_URL` | (unset) | the garage development site's URL |
| `BETTER_AUTH_SECRET` | own value (development only) | own value |

Netlify detects pnpm from the root `pnpm-lock.yaml` and `packageManager`. The garage site's build
migrates the development database (0025–0028); the console site doesn't.

Then test on development:
garage sign-in, the demo garage's main flows, console sign-in with two-step set-up, Open Garage
with a reason, Exit, Admin Users → Reset Two-Step Sign-In, a set-password invite link.

### 2. Production projects on Vercel (you)

| | `cvbms-garage` | `cvbms-volfconsole` |
|---|---|---|
| Repository / branch | `CarVolf/BMS-CarVolf`, `main` | same |
| Root directory | `apps/garage` | `apps/garage` |
| "Include files outside the root directory" | on (needs `packages/`) | on |
| Framework / install / build | Next.js; pnpm auto-detected; `vercel-build` script (migrates, then builds) | same (the script skips migrating when `APP_SURFACE=console`) |
| Region | `bom1` (from `apps/garage/vercel.json`) | same |
| Ignored build step | from `apps/garage/vercel.json` (production only, and only when the app or `packages/` changed) | same |
| Node.js | 24 | 24 |
| Env vars | copy every variable from `carvolf-bos`, plus `LINK_SIGNING_SECRET` | copy every variable from `carvolf-console`, plus the same `LINK_SIGNING_SECRET` |

Copy the variables with the dashboard, or `vercel env pull` from the old project and `vercel env add`
on the new one. Never print or paste the values into chat or a commit.

### 3. Back up, then the first production build (you approve; production database change)

1. Neon: create a branch of the production database named `before-phase-6-<date>`: an instant,
   restorable copy. Check `docs/operations/runbook.md` for the restore drill.
2. Trigger the first production build of `cvbms-garage` (merge to `main`, or redeploy). It applies
   0025–0028 to production. The old projects keep serving the domains and keep working.
3. Build `cvbms-volfconsole`.
4. Check both on their `*.vercel.app` production URLs: `/api/health` (`db: ok`, version = the
   `BMS-CarVolf` commit). Sign-in on these URLs only works if `BETTER_AUTH_URL` matches them; to
   test sign-in before the domain move, set `BETTER_AUTH_URL` to the `vercel.app` URL temporarily
   and set it back before step 4.

### 4. Move the domains (you; a brief interruption per domain)

1. Console first (fewer users): remove volfconsole.carvolf.com from `carvolf-console`, add it to
   `cvbms-volfconsole`. Check `/api/health` and console sign-in.
2. Then garage: move garage.carvolf.com from `carvolf-bos` to `cvbms-garage`. Check `/api/health`,
   sign-in, one job card, one invoice.
3. Disable the old projects (Ignored Build Step: always skip, or disconnect Git). **Don't delete them**:
   they are the rollback.

### 5. Rollback (any time in the first week)

Move the domain back to the old project. Its last deployment still runs, and the added schema
doesn't affect it. People are signed out once more (old cookie names). Data written in between stays.

### 6. After a clean week (you, with Claude)

- Archive `CVBMS-Garage` and `CVBMS-VolfConsole` on GitHub (archive, don't delete). Stop making changes
  there from the cut-over decision on; anything made there must be ported.
- Delete the old Vercel projects and Netlify sites.
- Delete the Neon backup branch once a restore drill from regular backups has passed.
- Update `README.md`, `CLAUDE.md` and the app runbooks to the new project names.

## Not in phase 6

- Switching the console project to `apps/volfconsole` (needs phase 4 and the support hand-over).
- Branch protection: private repositories on a free personal GitHub account can't protect branches;
  needs GitHub Pro, or moving the repositories into a GitHub organization.
