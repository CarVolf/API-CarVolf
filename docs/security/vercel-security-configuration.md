# Vercel security configuration

Team `xcarvolf` (named `jincarvolf` until 9 Dec 2026; Hobby plan; on 4 Dec 2026 moved from the blocked team `carvolf`, then from `car-volf-bms`, as projects `garage-carvolf` and `volfconsole-carvolf`; the table below describes the old projects until re-checked), projects `cvbms-garage` (garage.carvolf.com) and `cvbms-volfconsole`
(volfconsole.carvolf.com), both rooted at `apps/garage`. Read with the Vercel API on 3 Dec 2026
(settings and variable names only; no values read).

## As found

| Setting | cvbms-garage | cvbms-volfconsole |
|---|---|---|
| Vercel Authentication | All deployments except custom domains | same |
| Password protection / Trusted IPs | off (paid features) | off |
| Git fork protection | on | on |
| Protection bypass tokens | 1 | 1 |
| Production variables | separate from Preview; our secrets `sensitive` | same |
| Preview variables | only for branch `staging`, all `sensitive` except `APP_SURFACE`, `BETTER_AUTH_URL` (plain) on garage | all `sensitive` |
| Marketplace DB variables (`DATABASE_URL`, `PGPASSWORD`, `POSTGRES_*`…) and `BLOB_READ_WRITE_TOKEN` | type **encrypted** (readable by team members) | same |
| Region | `iad1` (from `apps/garage/vercel.json`) | `iad1` |
| Headers | CSP, HSTS (`includeSubDomains` from this change), X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy, COOP (from `next.config.ts`) | same code |
| Build guard | `vercel-ignore-build.sh`: production builds of `main` only; every Preview is skipped (staging retired 8 Dec 2026, `CARVOLF_DEPLOY` removed) | same |

Production and staging never share a secret or a database. Staging is no longer deployed (since 8 Dec 2026); its leftover Preview variables are unused.

## Manual steps (dashboard; a person does these)

1. **Bypass tokens.** Project → Settings → Deployment Protection → Protection Bypass for Automation.
   If nothing (CI, monitoring) uses the token, revoke it. If something does, rotate it and keep it in
   that tool's secret store only.
2. **Make stored credentials non-readable.** Marketplace-linked variables can't be switched to
   Sensitive in place. Either (a) accept it and keep team membership to the owner only (Team → Members),
   or (b) when the runtime role is rolled out (`database-security.md`), add `DATABASE_APP_URL` as
   Sensitive; that is the credential the app actually uses. For `BLOB_READ_WRITE_TOKEN`, re-add it as
   a Sensitive variable after disconnecting the store from the project, only if team membership grows.
3. **Team access.** Team → Members: only people who deploy. Enable two-factor on every Vercel account
   (Account → Authentication).
4. **Git integration.** GitHub → Settings → Applications → Vercel: limit repository access to
   `CarVolf/BMS-CarVolf`.
5. **Build logs.** Our scripts never print URLs or secrets (`vercel-migrate.sh`, `set-production-secrets.sh`).
   Spot-check the last production build log for `postgres://` or `vercel_blob_rw_`.
6. **Firewall / WAF.** Vercel's platform DDoS mitigation applies on every plan. Custom firewall rules
   (e.g. rate-limit `/api/auth/*` at the edge, block countries) need a paid plan. The app's own limits
   (Postgres-backed) cover sign-in, invites, exports and public pages regardless.
7. **Plan.** Hobby is for non-commercial use, and production and staging share one usage allowance.
   Moving to Pro also unlocks the firewall rules in step 6 and password-protected previews.

## Checklist before each production release

- [ ] `staging` deployed and tested on both preview hosts.
- [ ] No new `NEXT_PUBLIC_` variable holding a secret (`grep -rho "NEXT_PUBLIC_[A-Z_]*" apps/garage/src`).
- [ ] `curl -sI https://garage.carvolf.com | grep -i -E "content-security|strict-transport"` shows both headers.
- [ ] `/api/health` reports the expected commit, and the deployment's function region is `iad1` (US East, beside the production database).
