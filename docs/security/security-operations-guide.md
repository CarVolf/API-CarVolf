# Security operations guide

For whoever runs CarVolf day to day. Background: `security-audit-report.md`.

## Reading the audit trail

`security_event` (sign-in, failures, throttling, sign-out, revocation, password and MFA events, support
grants) and `activity_log` (per-garage business changes, console changes). There's no screen yet; query
the production branch read-only from the Neon SQL Editor.

```sql
-- Failed and throttled sign-ins in the last 24 hours, by IP network
select ip_prefix, event, count(*) from security_event
where created_at > now() - interval '24 hours' and event in ('sign_in_failed', 'sign_in_throttled', 'mfa_failed')
group by 1, 2 order by 3 desc limit 20;

-- Everything one account did recently
select created_at, app, event, detail from security_event
where user_id = '<user id>' order by created_at desc limit 50;
```

Column names follow `packages/database/src/schema/system.ts`; check there if a query fails.

## Alerts to set up (not configured yet)

| Signal | Threshold to start with | Where |
|---|---|---|
| `sign_in_failed` from one network | > 50 in 15 min | scheduled query, or Sentry cron monitor |
| `sign_in_throttled` for one account | any | same |
| `mfa_failed` on a console account | 3 in 15 min | same |
| `mfa_disabled` | every one (garage staff turning two-step off) | same |
| `support_opened` | every one (low volume) | email to the owner |
| `rate_limit.unavailable` log line | any | Vercel log drain / Sentry |
| `security_event.write_failed` log line | any | same |

Sentry is wired in but off until `SENTRY_DSN` / `NEXT_PUBLIC_SENTRY_DSN` are set in production.

## Incidents

| Situation | Do this |
|---|---|
| A staff member leaves | Garage app → Staff → Deactivate (ends their garage sessions at once) |
| A console admin leaves or a laptop is lost | Console → Admin Users → Disable (ends console sessions, forgets trusted devices) |
| Admin lost their authenticator | Another Super Admin: Admin Users → Reset Two-Step Sign-In (reason required) |
| Garage staff lost their authenticator and backup codes | No screen yet. In the Neon SQL Editor on `main`, after confirming who is asking: `delete from two_factor where user_id = '<id>'; update "user" set two_factor_enabled = false where id = '<id>';` They sign in with the password and can turn it on again. Note it in the ticket |
| A customer's rating link expired or locked | Share it again from the completed job: a new link, valid for a day |
| A garage stops paying / abuse | Console → Garage → Suspend (garage-app sessions of its staff end) |
| `BETTER_AUTH_SECRET` may have leaked | Run `infrastructure/scripts/set-production-secrets.sh`, redeploy both projects. Everyone is signed out; TOTP secrets are encrypted with keys derived from it, so console admins must set up two-step sign-in again |
| Database credential may have leaked | Neon Console → Roles → reset password of `neondb_owner` (and `carvolf_app` once it exists), update Vercel variables, redeploy. Output of `neonctl roles reset-password` prints the password: send it to `/dev/null` |
| Blob token leaked | Vercel → Storage → the store → rotate token; redeploy |
| Suspected data change | `activity_log` for the garage, then Neon point-in-time restore into a new branch to compare (never restore over `main`) |

## Routine

- Weekly: skim failed sign-ins and support grants.
- Monthly: `pnpm audit --prod`; review Vercel team members and bypass tokens.
- Quarterly: test a Neon point-in-time restore (`database-security.md`); rotate `CRON_SECRET`.
- Each release: the checklist in `vercel-security-configuration.md`.

## Rules that keep it secure

- Production secrets are set by a person with `set-production-secrets.sh`, never pasted in chat or committed.
- Never run tests, seeds or demo data against `main`.
- Authorization changes update `rbac-permission-matrix.md` in the same commit.
- New mutations: a DAL guard first, `garageId` from the context, `logActivity` in the transaction. The
  guardrail tests fail CI otherwise.
