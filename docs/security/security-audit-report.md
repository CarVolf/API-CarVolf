# Security audit report

Date: 3 Dec 2026. Baseline: `security-baseline-report.md`. Fixes: `security-remediation-report.md`.
Tests: `security-test-report.md`.

## Method

- Read the auth, session, rate-limit, storage, env and header code; ran the existing suites as a baseline.
- Two independent read-only reviews: all 34 garage `"use server"` files (guards, rights, `garageId`
  scoping, referenced ids, mass assignment, raw SQL), and all 18 platform action files, 26 route
  handlers, public pages, proxy and env. **Every finding below was re-verified by reading the code
  (and, where fixed, by a test that fails without the fix)** before it was accepted.
- Read-only checks of Vercel (project protection, variable scopes and types, names only) and Neon
  (branches, roles). One read-only SQL query on production was blocked by the session's permission
  rules and not retried; nothing in this report depends on it.
- `pnpm audit --prod` for dependencies.

Status words: **Fixed** (code changed, test proves it), **Prepared** (change written, needs a
person to run it), **Open: decision** (needs the owner's call), **Open** (accepted or deferred),
**Not tested**.

## Findings

| ID | Finding | Severity | Status |
|---|---|---|---|
| F-01 | A non-admin holding the **staff settings** right (possible on a custom role) could assign any non-admin role, including roles with rights they lack, to new or existing staff, and get a set-password link (= the account) of any non-admin colleague whose rights exceed theirs. `canManageRole` let the settings right bypass the "within your own rights" rule the approved matrix states | Medium | **Fixed** |
| F-02 | `updateStaff` checked the person's *current* role against the actor's rights but never the *new* role, so a role change was unbounded (found by the F-01 regression test) | Medium | **Fixed** |
| F-03 | Open redirect after sign-in: `?next=/%09/evil.com` passed `safeNext` (string checks); the URL parser drops the tab and resolves `//evil.com`. A phishing link could land a freshly signed-in user on an attacker's page | Medium | **Fixed** |
| F-04 | `saveGarageDetails` (legal name, GSTIN, PAN, contact, primary address) was open to any console Admin with the Garages area; the approved matrix §3 reserves "edit locked garage details" to Super Admins. GSTIN and legal name print on tax invoices | Medium | **Fixed** |
| F-05 | Branch assignments limit what staff **see**, not what they **change**: lock/load helpers for jobs, job cards, invoices, estimates, inspections, QC and gate passes filter by `garageId` only, so a person limited to Branch A, with the module right, can act on a Branch B record whose id they know (ids are UUIDs, but appear in URLs and notifications). Same garage only, never cross-tenant. A purchase order's `branchId` came from the client unchecked | Medium | **Fixed**: purchase orders check the branch; `lockJob`, `lockWorkOrder` and `lockInvoice` take the person's branches (all 37 call sites: check-in, job cards, estimates, inspections, QC, delivery, RWR, invoices). Payments are per customer, not per branch, and stay garage-scoped |
| F-06 | `resendOwnerInvite` returns the owner's set-password URL to any console Admin with the Garages area. If the owner hasn't set a password, the Admin can open it first and hold that garage's Garage Admin account. The temporary-password route for the same account is already Super-Admin-only | Medium | **Fixed** (decision: Super Admins only) |
| F-07 | The running app connects as `neondb_owner`, the only role on the production branch: it can create/drop tables, change grants, and update or delete `activity_log` and `security_event` rows. A SQL injection or a compromised dependency would have full control | Medium | **Prepared** (`infrastructure/sql/runtime-role.sql` + `DATABASE_APP_URL`) |
| F-08 | Neon branch `main` (production) is not marked **protected**. The `staging` branch was created from `main` with its data (`init_source: parent-data`, 2 minutes after `main` was created) | Medium (operational) | **Prepared** (manual steps) |
| F-09 | On Vercel, the marketplace-injected database credentials (`DATABASE_URL`, `PGPASSWORD`, `POSTGRES_*`) and `BLOB_READ_WRITE_TOKEN` are type `encrypted`, not `sensitive`: any team member can read them back in the dashboard or with `vercel env pull`. Our own secrets are `sensitive` | Low | **Prepared** (manual steps) |
| F-10 | Setting a staff member to Deactivated through the edit form (`updateStaff`) skipped what Deactivate does: no sign-out (G5) and no "can't deactivate yourself" check | Low | **Fixed** |
| F-11 | CSV formula escape missed a leading space before `=`/`@` (some spreadsheet apps still evaluate `" =cmd|…"`) | Low | **Fixed** |
| F-12 | HSTS without `includeSubDomains` | Low | **Fixed** |
| F-13 | `storage.ts` accepts any `*.public.blob.vercel-storage.com` URL as "ours" for email attachments (any Blob store, same folder path). https-only, fixed host suffix, Super Admin only; no internal-network SSRF | Low | **Fixed**: only this project's store host, read from the Blob token |
| F-14 | Rating share/email actions write (`job_rating` row, email to the customer) under the Completed Jobs **view** right | Low | Accepted (decision: keep rating without login; security checks reviewed, see F-18) |
| F-15 | Giving login to a staff record whose email already has a CarVolf password (another garage, or a console admin) links that account to this garage without the person's consent. No token, no takeover; can plant a membership | Low | Accepted (decision 3 Dec 2026: behaviour unchanged) |
| F-16 | About 18 actions pass unvalidated ids to Postgres; a malformed id gives an unhandled 500 (logged) instead of a message. No data exposure | Low | **Fixed** for the 18 actions found (plus the two rating actions) |
| F-17 | `esbuild` 0.18 (via `drizzle-kit` → `@esbuild-kit`): dev-server request forgery (GHSA-67mh-4wv8-2f99). Affects `drizzle-kit` tooling only, never the deployed app | Low | Open (waits on drizzle-kit) |
| F-18 | Rating links never expire; ~480 guesses/day at the last-4-digits check per link (carried from G8) | Low | **Fixed** (decision: links last 1 day; 10 wrong answers lock a link; sharing again gives a new one) |
| F-19 | Self-service password reset and email verification are off until an email provider (Resend) is configured (G4). Recovery is admin-assisted | Medium (availability) | Open: needs Resend |
| F-20 | Password hashing is Better Auth's scrypt (N=16384, r=16, p=1, 64-byte key). Not Argon2id/bcrypt as the brief lists, but scrypt is memory-hard and on OWASP's recommended list. Switching would need a rehash-on-login migration for no clear gain | Info | Accepted |
| F-21 | Garage Admins (who control a garage's money and staff) sign in with a password only; MFA is enforced for console accounts only | Low | **Fixed** (decision: optional): staff can turn on two-step sign-in in My Profile |
| F-22 | No breached-password check (e.g. Have I Been Pwned k-anonymity) on new passwords | Low | Open |
| F-23 | Vercel team is on **Hobby** (commercial use not allowed; no paid firewall rules, no Deployment Protection for production custom domains by IP). One protection-bypass token exists on each project | Info | Requires manual review |
| F-24 | PostgreSQL Row Level Security is not used. Isolation is enforced in the application (`garageId` on every query, checked by a static guardrail test, plus integration tests). RLS evaluated, not enabled: see `database-security.md` | Info | Accepted for now |

## What was checked and found sound

- **Cross-tenant isolation:** no IDOR found in 52 action files or 26 route handlers. Every
  client-supplied id is filtered by the context's `garageId`, child rows are reached through a
  checked parent, referenced ids (customer, vehicle, part, supplier, branch, role, staff…) are
  checked against the garage before insert. `garageId` always comes from the server context.
- **Mass assignment:** inserts and updates use explicit field lists.
- **SQL injection:** all queries through Drizzle parameters; the one `sql.raw` uses names from a constant
  map keyed by a zod enum.
- **Console escalation:** Admins can't invite, update, disable or reset MFA of admins; nobody changes
  their own role, disables themselves or resets their own MFA; the last Super Admin is protected under
  a row lock.
- **Route handlers:** all 26 guarded; exports need the module's export right, are rate-limited and
  audited; cron fails closed without `CRON_SECRET` and compares in constant time; file download has
  `nosniff`, `no-store`, RFC 5987 names.
- **XSS:** 8 `dangerouslySetInnerHTML` uses, all server-generated QR SVGs; email previews render in an
  iframe sandboxed without scripts.
- **Client exposure:** only `NEXT_PUBLIC_SENTRY_DSN` / `_ENVIRONMENT` are public; no
  localStorage/sessionStorage use; no browser source maps.
- **Transport:** Neon connections forced to `sslmode=verify-full`.
- **Environments:** production and staging variables are fully separate on Vercel (staging values
  scoped to branch `staging` in Preview); previews behind Vercel Authentication; fork protection on.
