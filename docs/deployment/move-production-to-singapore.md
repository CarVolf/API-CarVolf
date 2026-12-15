# Moving production to Singapore

Status: **superseded on 15 Dec 2026.** Production now runs on a new, empty Neon project, `db-carvolf` (`quiet-cherry-82250960`, Singapore, branch `main`); all earlier data was discarded on purpose, `lucky-thunder-34174084` is deleted, and the other projects named here are to be deleted. This page is kept as the record of the 8 Dec move.

Previous status: **done on 8 Dec 2026, to a different project than planned.** Production ran on Neon `lucky-thunder-34174084` (the Vercel store `neon-rose-cushion`, org `Vercel: JinCarVolf`), branch `production` (the default), with functions in `sin1`; commit `9aaf427`. `curly-unit-82079892` below was not used. `lucky-mouse-08622826` is read-only and kept as the rollback until 22 Dec 2026. Written 7 Dec 2026; the steps below are the original plan.

What the cutover taught, for any future move:

- **`default_transaction_read_only = on` does not freeze this app.** It opens read-write transactions explicitly, so writes went through while the database was "frozen" (8 Dec, 09:14 UTC). Freeze with one session holding `LOCK TABLE <every public table> IN EXCLUSIVE MODE`: reads, and so the copy, still work. Keep the lock until the new deployment is live.
- **Compare before switching.** Per table, the row count and an md5 of the rows on both sides must match. The drill's PASS alone did not catch rows written during the copy.
- **Check `DATABASE_URL`'s `updatedAt` on both Vercel projects before freezing** (`vercel api "/v10/projects/<project>/env?decrypt=false"`). Set it by piping `neonctl connection-string … --pooled` into `vercel env add`; a typed value went in wrong once.
- **The Neon store re-attaches itself.** Neon pushed its `DATABASE_URL_*` variables back into both projects after a disconnect, following the project's default branch. The build guard then refused (correctly). Make the production branch the default first, then disconnect (`vercel integration resource disconnect bms-carvolf <project>`); it stays disconnected after that.
- The copy (`scripts/db-restore-drill.ts --source --target`, no `pg_dump` needed) took about 4.5 minutes; saves were blocked for 8 min 45 s in all.

> On 7 Dec 2026 the `sin1` line reached `main` early through the routine `staging` → `main` release (PR #18), while the database was still in US East. Every query then crossed the Pacific and the dashboard slowed down. It was reverted to `iad1` the same day. The `sin1` change stays on branch `production-singapore` until the cutover window.

Production serves users in India from US East: Neon project `lucky-mouse-08622826` (`aws-us-east-1`, branch `production`) with Vercel functions in `iad1`. Each query stays in US East, but every request makes one India–US round trip. Measured on 7 Dec 2026 from India: `x-vercel-id: bom1::iad1::…` and 0.36–0.42 s to the first byte of `/api/health`. This plan moves the database to a new Neon project in Singapore (`aws-ap-southeast-1`) and the functions to `sin1`, which brings that round trip down to roughly 30–60 ms.

Production facts here come from `CLAUDE.md`, `README.md` and the runbook. Claude can't see the production Neon organization, so step 0 asks you to confirm them.

## Decision first: Singapore now, or Mumbai once

Neon has no India region (its region list, checked 7 Dec 2026: US East ×2, US West, Frankfurt, London, Singapore, Sydney, São Paulo). Singapore is the closest.

| | Neon Singapore (this plan) | A provider with Mumbai (`ap-south-1`): AWS RDS/Aurora, Supabase, Google Cloud SQL |
| --- | --- | --- |
| Request round trip from India | ~30–60 ms | ~5–20 ms |
| Customer data in India (roadmap P-1, PR-217, risk R-9) | **No**, still outside India | Yes |
| Tooling that keeps working | Neon branches (staging, drills), PITR, `neonctl`, the bootstrap and restore scripts | Staging, the restore drill, the bootstrap script and the runbook need reworking; no copy-on-write branches |
| Effort | One evening, one 30-minute window | Days of setup and testing, then a similar window |

**Recommendation:** Singapore now, unless a customer or counsel needs data in India within the next few months. In that case go straight to Mumbai, so production only moves once. Either way, don't claim Indian data residency after this move.

## What changes

| | Today | After |
| --- | --- | --- |
| Database | Neon `lucky-mouse-08622826`, `aws-us-east-1` | New Neon project, `aws-ap-southeast-1`, in the same organization (`org-purple-scene-46509064`) |
| Functions (both apps) | `iad1` | `sin1`: one line in `apps/garage/vercel.json`. Both Vercel projects build from `apps/garage`, so this moves the garage app and the console together |
| Users | Signed in | Still signed in. Sessions live in the database and are copied; `BETTER_AUTH_SECRET` doesn't change |
| Old database | Production | Read-only, kept for two weeks as the rollback |

Don't reuse `bms-carvolf` (`dry-lake-07532364`) even though it's already in Singapore. It's staging and the old production backup, and it belongs to the old, blocked Vercel team.

## Traps to avoid

- **Don't use `set-production-secrets.sh` for this.** Besides `DATABASE_URL`, it generates new `BETTER_AUTH_SECRET`, `LINK_SIGNING_SECRET` and `CRON_SECRET` values. That would sign everyone out and break unused set-password links. Its prompt also still names `bms-carvolf` branch `main`, which is no longer production. Change only the database variables (step 4).
- **Change `DATABASE_URL`, and remove every other database variable.** `scripts/vercel-migrate.sh` migrates only through `DATABASE_URL` (with `-pooler` dropped) and fails the build if `DATABASE_URL_UNPOOLED`, `DATABASE_URL_DIRECT` or `DATABASE_APP_URL` names a different database, so a stale one blocks the deploy instead of migrating the old database. Before 8 Dec 2026 it preferred `DATABASE_URL_UNPOOLED`, and that took production down.
- **Move the functions and the database together.** With functions in `sin1` and the database still in US East, every query crosses the Pacific, which is far slower than today. The `sin1` change waits on its own branch until the window, not on `staging`, which is merged into `main` for routine releases. That's the one exception to "staging first".
- **Avoid the cron.** `/api/cron/archive-inspection-photos` runs at 21:30 UTC (03:00 IST). Keep the window clear of it.

## Steps

"You" means someone with the Neon, Vercel and GitHub logins. Claude can prepare the branch, review output and run read-only checks, but doesn't sign in to dashboards or handle secrets.

### 0. Preflight (you, any day before)

Read from the Neon console on 7 Dec 2026, with one read-only query in the SQL editor. The two Vercel rows come from the Vercel CLI (names only, no values). In the console the production project is also named `bms-carvolf`, like the staging project in the other organization; go by the ID.

| Check | Value |
| --- | --- |
| Postgres version | 18 (18.7) |
| Database name and owner role | `neondb`, owned by `neondb_owner`; one branch, `production` (`br-steep-meadow-bbh4z7c2`), created 4 Dec 2026 |
| Database size | 15 MB (`pg_database_size`); branch logical size 38 MB. The copy takes seconds, not minutes |
| Neon plan; PITR retention; scale to zero on or off | **Free plan.** PITR history 6 hours. Scale to zero on (default timeout). Autoscaling 0.25–2 CU. Branch not protected. Maintenance window Fridays 04:00–05:00 UTC |
| Extensions (`select extname, extversion from pg_extension;`) | `plpgsql` 1.0, `pg_session_jwt` 0.5.0 (Neon installs it in new projects; the Data API is off) |
| Roles other than the owner (`\du`), e.g. a least-privilege `carvolf_app` | None of ours. Only Neon's own: `authenticator`, `anonymous`, `authenticated`, plus system roles. No `carvolf_app` |
| Database variables on `garage-carvolf` and `volfconsole-carvolf`, environment Production (names only: `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `DATABASE_URL_DIRECT`, `PGHOST`…) | **`DATABASE_URL` only**, on both projects (type Secret). No `DATABASE_URL_UNPOOLED` or `DATABASE_URL_DIRECT`, so the build's migration step derives the direct host by dropping `-pooler` |
| Is the database attached through a Vercel–Neon integration, or set by hand? | **By hand.** Neon's Integrations page offers Vercel as "Add" (not connected), and the project was created in the Neon console |
| The organization can create a project in `aws-ap-southeast-1` | Yes, it's in the account's region list |
| Root directory of each Vercel project (expected: `apps/garage` for both) | `apps/garage` for both; Node 22.x; region `iad1`, which comes from `vercel.json` |

No integration is connected, so step 4.4 overwrites the variables by hand, as `CLAUDE.md` says. The README's note that they come from a Vercel-connected Neon store is out of date.

**What the Free plan means here.** Production has 6 hours of point-in-time history, not the 7 days the runbook asks for. Scale to zero is on, so the first request after a few idle minutes waits for the compute to start. The new project inherits the same limits unless the organization upgrades. Neither blocks the move, but the rollback has to rely on the old project and the dumps, not on a long PITR window.

Also install PostgreSQL client tools whose major version is at least 18, the server's (`brew install postgresql@18`; this Mac has none yet).

**Run every copy step from a clean checkout of the commit production serves** (the version `/api/health` reports), for example `git worktree add ../prod-copy <commit>` and `pnpm install` there. `db-restore-drill.sh` applies pending migrations from the checkout it runs in. From a `staging` checkout with unreleased migrations, it would apply them to the new production database.

### 1. Create the Singapore project (done 7 Dec 2026)

Created as `carvolf-production` (`curly-unit-82079892`), branch `production` (`br-divine-wildflower-bijhberr`), `neondb` owned by `neondb_owner`, Postgres 18.7, 0.25–2 CU, scale to zero on, 6 hours of history: the same as production. Checked empty (no tables). The steps, for the record:

1. Neon → organization `org-purple-scene-46509064` → New project named `carvolf-production`: region **AWS Asia Pacific (Singapore), `aws-ap-southeast-1`**, the **same Postgres version** as production, default branch named `production`, same database name.
2. Match production's settings: autoscaling 0.25–2 CU, and the longest PITR retention the plan allows. On the Free plan that's what production has today: scale to zero on, 6 hours of history. If the organization upgrades first, turn scale to zero off, set at least 7 days of history, and protect the `production` branch.
3. Nothing extra to create, and leave the Data API off. One difference from production: the new project has only `plpgsql`; production also has `pg_session_jwt`, which Neon installs for the Data API and the app doesn't use. The dump includes `CREATE EXTENSION IF NOT EXISTS pg_session_jwt`, so the rehearsal (step 2) shows whether the restore can create it. If it fails there, run `create extension pg_session_jwt;` on the target before restoring.
4. Leave the database empty.

### 2. Rehearse the copy (you, any day before; Claude can review the output)

The `pg_dump` path in this repository has never run against a real database (runbook, restore drill record), so time it once before the window.

1. In `apps/garage`, dump production. A dump only reads, so it's safe while the app is live:
   `BACKUP_DATABASE_URL=<production direct URL> scripts/db-backup.sh <secure folder outside the repo>`
2. On the new project, create a throwaway branch `rehearsal` from `production` (it's empty). Restore into it and verify:
   `SCRATCH_DATABASE_URL=<rehearsal branch direct URL> scripts/db-restore-drill.sh <secure folder>/cvgarage-<stamp>.dump`
   The drill restores, applies any pending migrations and compares row counts, the latest invoice and payment, document sequences and foreign keys with the dump's manifest. It must print PASS.
3. Note how long steps 1 and 2 took. That time plus 15 minutes is the length of the window.
4. Delete the `rehearsal` branch (it holds customer data). Keep or securely delete the dump.
5. Rehearse the freeze and the unfreeze from steps 4.2 and 5 on a throwaway staging branch, to confirm the owner role may run both.

### 3. Prepare the code (Claude, before the window)

1. Branch `production-singapore` from `main` (done 7 Dec 2026): `apps/garage/vercel.json` `"regions": ["iad1"]` → `["sin1"]`, with `CLAUDE.md`, `README.md`, the runbook, `docs/security/vercel-security-configuration.md` and both production scripts updated to match. Pushed, not merged.
   The new project's ID, `curly-unit-82079892`, is filled in (7 Dec 2026).
2. Pick the window, for example 23:00–23:30 IST (17:30–18:00 UTC), and tell garages and console admins beforehand that the apps are down during it. Treat it as downtime, not read-only: sessions are refreshed in the database and rate limits are counted there, so ordinary page loads and sign-in may also fail while writes are frozen.

### 4. The window (you; Claude on hand to check output)

1. **Check the starting point.** Garage and console `/api/health` both show `db: ok` and the current `main` commit. Note the deployment IDs, which you'll need for a rollback.
2. **Freeze writes on the old database.** The downtime starts here. Connect to `lucky-mouse-08622826` directly as the owner:
   ```sql
   alter database <dbname> set default_transaction_read_only = on;
   select pg_terminate_backend(pid) from pg_stat_activity
    where datname = current_database() and pid <> pg_backend_pid();
   ```
   New connections are now read-only, so any write fails loudly instead of being lost. Check that it holds: `select current_setting('default_transaction_read_only');` from a new session returns `on`.
3. **Final copy.** Run `db-backup.sh` against production again, then `db-restore-drill.sh` into the new project's **`production`** branch, which must still be empty. It must print PASS.
4. **Point both projects at Singapore.** In Vercel, for `garage-carvolf` and then `volfconsole-carvolf`, environment Production only, replace `DATABASE_URL` with the new project's **pooled** URL. It's the only database variable on either project (step 0). Don't add an unpooled one. Use the dashboard, or for each variable:
   `vercel env add <NAME> production --project <project> --scope xcarvolf --sensitive --force` (it asks for the value without echoing it).
   Don't touch any other variable.
5. **Deploy.** Merge `production-singapore` into `main` and push. Both projects build: the ignore step (`infrastructure/scripts/app-changed.sh`) counts any change under `apps/garage`, `vercel.json` included. The garage build "migrates" the new database, where there's nothing left to apply. Then merge `main` into `staging` so the next release doesn't undo the region.
6. **Verify.**
   - `curl -sI https://garage.carvolf.com/api/health`: the `x-vercel-id` header's second part is `sin1` (for example `bom1::sin1::…`), the body has `db: ok`, and the version is the new commit. Do the same for the console.
   - Neon: the new project shows active connections; the old one shows none after the deploy.
   - As a real user: sign in, open a job card, save a small change, open an invoice. Check that the change is in the **new** database and not in the old one.
   - Compare page timing with before: `curl -s -o /dev/null -w '%{time_starttransfer}\n' https://garage.carvolf.com/api/health` a few times.
7. **Decide go or no-go before the window closes.** Leave the old database read-only.

### 5. Rollback

- **Before anyone saves to the new database** (during the window): in Vercel, put the old database variables back on both projects. Then Instant Rollback each project to the deployment noted in 4.1, and revert the merge on `main`. Unfreeze the old database. The session default is now read-only, so override it first:
  ```sql
  set default_transaction_read_only = off;
  alter database <dbname> set default_transaction_read_only = off;
  ```
  Nothing is lost.
- **After saves have reached the new database:** rolling back means copying the other way: freeze the new database, then dump and restore into a fresh branch of the old project before switching. Without that, every save since the cutover is lost. This is why the decision is made inside the window.

### 6. After two clean weeks (you, with Claude)

- Take a final dump of `lucky-mouse-08622826` and store it with the backups, then delete the project.
- Run the monthly restore drill against the new project and record it in the runbook.
- Update the business documents (R-9, PR-217, P-1, the technical architecture and database design documents) to say Singapore, data still outside India, and run `pnpm docs:export` in `apps/garage`.

## Monitoring

- Sentry and the Vercel logs for the first hour, especially database timeouts (`health.db_down`) and read-only errors. A read-only error after the cutover means something still points at the old database.
- Neon monitoring on the new project: connections, CPU, and whether the compute suspends (scale to zero should be off).
- Re-measure the response time a day later at a busy hour and record it in the runbook's performance notes.
