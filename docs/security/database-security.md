# Database security (Neon)

Project `bms-carvolf` (`dry-lake-07532364`), Postgres 18, aws-ap-southeast-1, a Vercel Marketplace
store. Inspected read-only on 3 Dec 2026.

## As found

| Item | State |
|---|---|
| Branches | `main` (production, `br-dry-dawn-bitg87f8`, Vercel production branch: delete blocked by Neon) and `staging` (`br-withered-bar-bijyfama`, created from `main` **with data**, 2 minutes after `main`) |
| Branch protection | `main`: **not protected** |
| Roles | One: `neondb_owner` (password). Used by the running app **and** by migrations |
| Connection | App: pooled `DATABASE_URL`. Migrations: `DATABASE_URL` with `-pooler` dropped, i.e. the same database through its direct endpoint (`scripts/vercel-migrate.sh`, which fails the build if `DATABASE_URL_UNPOOLED`, `DATABASE_URL_DIRECT` or `DATABASE_APP_URL` names another database). TLS forced to `sslmode=verify-full` in code |
| Credentials | Only in Vercel variables (production) and gitignored `.env.local`. Never in the browser bundle (no `NEXT_PUBLIC_` database variable) |
| Queries | Drizzle, parameterised; one `sql.raw` with constant identifiers |
| Sensitive columns | Passwords (scrypt hashes, `account.password`), TOTP secrets and backup codes (encrypted, `two_factor`), invite tokens (SHA-256 only), salaries, customer phone/email/address. No card or bank data |
| Audit tables | `activity_log`, `security_event`: no code updates or deletes them (checked) |
| RLS | Not enabled |

## Least-privilege runtime role (prepared, not applied)

| Role | Used by | Can |
|---|---|---|
| `neondb_owner` | migrations (`DATABASE_URL`, direct endpoint), the bootstrap script, people doing maintenance | everything |
| `carvolf_app` (new) | the running app (`DATABASE_APP_URL`) | SELECT/INSERT/UPDATE/DELETE on app tables; INSERT only on `activity_log` and `security_event`; no DDL, no grants, nothing in the `drizzle` schema |
| read-only (optional, later) | reporting | SELECT |

Grants: `infrastructure/sql/runtime-role.sql`. Future tables get the same grants automatically
(`ALTER DEFAULT PRIVILEGES FOR ROLE neondb_owner`). `ON DELETE CASCADE` from garage or user deletion
still clears audit rows, because referential actions run as the table owner.

### Runtime role rollout (a person runs this; staging first)

1. Neon Console → project `bms-carvolf` → branch **staging** → Roles → New role `carvolf_app`. Copy
   the password straight into step 3; don't paste it anywhere else.
2. Run the grants as the owner on that branch:
   `psql "<staging owner direct URL>" -v ON_ERROR_STOP=1 -f infrastructure/sql/runtime-role.sql`.
   Every verification line must say `ok`.
   If `REVOKE neon_superuser` fails (Neon may not allow it for Console-made roles), drop that role and
   create it in SQL instead, as the owner:
   `CREATE ROLE carvolf_app LOGIN PASSWORD '<generated>' NOINHERIT;` (then re-run the file).
3. Vercel → `garage-carvolf` and `volfconsole-carvolf` → Settings → Environment Variables → add
   `DATABASE_APP_URL` (Preview, branch `staging`, **Sensitive**) = the **pooled** URL of `carvolf_app`
   on the staging branch.
4. Push to `staging`; test sign-in, a job card through to invoice and payment, an export, console
   garage edit, and the daily cron on the staging Previews of `garage-carvolf` and `volfconsole-carvolf`.
5. Repeat 1–4 on branch `main` with the Production scope, then redeploy production.
6. Rollback at any point: delete `DATABASE_APP_URL` from that environment and redeploy. The app falls
   back to `DATABASE_URL`. No data or schema changes.

Not tested: there is no full Postgres available locally (PGlite is single-user), so the grants have
only been reviewed, not executed. The file's verification query exists for that reason.

## Branch protection and data

1. Neon Console → branch `main` → **Protect branch**. Protected branches can't be deleted or reset
   and get new passwords when a child branch is made from them. Availability depends on the Neon plan
   (not checked here); if the option is missing, the Vercel-production restriction on deleting `main`
   still applies, and IP Allow (also plan-dependent) is the next best control.
2. `staging` was branched from `main` with its rows. Check whether it holds real customer data from
   production (it was created 2 minutes after `main`, so probably only the seed). If it does, reset it
   from a schema-only branch and re-seed demo data, as the earlier `pre-production` branch was.
3. Backups: Neon keeps history for point-in-time restore according to the plan's retention window
   (check Settings → Storage). Test a restore once a quarter: create a branch from `main` at a past
   time, count rows in `garage`, `invoice`, `payment`, delete the branch. Logical backups taken on
   2 Dec 2026 are at `~/CarVolf-backups/2026-12-02-before-delete` (outside the repo).

## Row Level Security: evaluated, not enabled

- Today every request runs as one database role through Neon's pooler (transaction mode). RLS keyed on
  the tenant would need `SET LOCAL app.garage_id = …` inside **every** transaction, and every
  ad-hoc `db.select` outside a transaction would need wrapping. That touches every service.
- The owner role bypasses RLS on its own tables, so RLS means nothing until the app runs as
  `carvolf_app` (above). Order: runtime role first, then RLS.
- When it's done: enable RLS with `FORCE ROW LEVEL SECURITY` on operational tables, policy
  `garage_id = current_setting('app.garage_id')::uuid`, a `db.tenant(ctx, fn)` wrapper that opens the
  transaction and sets the variable, and a test that a query without it returns nothing.
- Until then, the static tenant-scope guardrail and the cross-tenant tests are the control.
