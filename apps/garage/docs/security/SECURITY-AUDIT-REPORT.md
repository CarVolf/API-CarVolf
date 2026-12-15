# CarVolf BOS: Security Audit Report

| | |
| --- | --- |
| Product | CarVolf BOS (CarVolf Garage), live at garage.carvolf.com |
| Code audited | Branch `Sufiyan/run-project-523140` (based on `bd184c4`, the deployed commit) |
| Date | 23 Nov 2026 |
| Method | Source review, automated scans (endpoint guard inventory, tenant-scope scan, secret patterns in files and full git history, `npm audit`), the full automated test suite against an isolated local database, a production build with bundle inspection, local HTTP tests, and read-only `GET` requests to production for headers |
| Limits | No destructive testing; no production data read; no production settings, credentials or deployments changed. Supabase is **not used** (section 6) |

---

## 1. Executive summary

**Overall:** the application's security design is strong.
- Every server action and route handler checks authorisation on the server.
- Tenant isolation is enforced on every query and covered by tests.
- Tokens are strong and stored hashed; passwords are hashed by Better Auth.
- Strict security headers are live in production.
- No secret is committed to git, the history or the browser bundle.

The audit found **no critical vulnerability** and **no cross-tenant access**.

**Fixed in this audit (verified, not yet deployed):**

| ID | Finding | Severity |
| --- | --- | --- |
| SEC-01 | A non-admin with the staff settings right could take over a Garage Admin account (Reset Access link) or promote themselves to Garage Admin | **High** |
| SEC-02 | Unused Better Auth routes let a signed-in user bypass the app's validation and audit (profile, password, email, reset) | Medium |
| SEC-03 | Vulnerable nested dependency (`zod` < 4.6.6 under `@vercel/blob`) — 4 high advisories | Medium (low exploitability) |
| SEC-04 | Uploaded images were checked by declared type only, not content | Low |
| SEC-05 | Lint-tool dependency advisories (non-breaking upgrade) | Low |

**Open risks needing your decision or infrastructure access (not code bugs):**

| ID | Risk | Severity |
| --- | --- | --- |
| SEC-06 | Production database outside India (Singapore since 8 Dec 2026, US East before) | High (compliance/trust) |
| SEC-07 | No database-level tenant enforcement (row-level security, tenant-aware foreign keys) | Medium (defence in depth) |
| SEC-08 | No two-factor sign-in for CarVolf console admins | Medium |
| SEC-09 | No staging environment; migrations applied by hand | Medium |
| SEC-10 | No centralised security monitoring or alerting; Sentry, uptime and backup schedule unconfirmed | Medium |

**Production readiness:** ready for a supervised pilot **once SEC-01 – SEC-05 are deployed**. Before wider launch, resolve SEC-06, SEC-08 and SEC-10 (section 15).

---

## 2. Scope

| Area | Inspected |
| --- | --- |
| Code | `src/**` (621 files): 161 server actions in 43 files, 19 route handlers, `proxy.ts`, `instrumentation*.ts`, `env.ts`, `server/**` (auth, DAL, db, storage, rate limits, export, logging) |
| Configuration | `next.config.ts` (CSP and headers), `vercel.json`, `drizzle.config.ts`, `.github/workflows/ci.yml`, `.gitignore`, `.env.example`, local `.env.local` (names only) |
| Database | Schema and 12 migrations (`drizzle/`), latest snapshot (69 tables), constraints, indexes; see document 08 |
| Dependencies | `package.json`, `package-lock.json`, `npm audit` |
| Build output | `.next/static` after a production build |
| Production | Response headers, health endpoint, unauthenticated redirect, source-map exposure (read-only `GET`) |
| Tests | 74 test files, 502 tests (unit, integration with an isolated PGlite database, guardrails) |

## 3. Security findings

### SEC-01 · Garage Admin takeover and self-promotion through staff settings — High

| | |
| --- | --- |
| Affected | `src/features/staff/actions.ts` (`updateStaff`, `createStaff`, `setStaffStatus`, `deleteStaff`, `giveLoginAccess` → `issueLogin`), `src/features/staff/role-actions.ts` (`saveRole`, `resetRoleToTemplate`, `createRole`, `duplicateRole`) |
| Description | Any staff member whose role carries **Staff · Settings** could: (1) use *Reset Access* on a Garage Admin, receive a fresh set-password link and take over that admin's account; (2) change their **own** role to Garage Admin through the staff edit form (only per-person overrides blocked self-edits); (3) give the Garage Admin role to others, or edit, deactivate or delete a Garage Admin; (4) widen the rights of their own role or create roles with rights they don't have |
| Evidence | `issueLogin` issued a token for any linked member (`issueToken = !(hasPassword && !wasLinked)`) with no check on the target; `canManageRole` returns true for anyone with staff settings; no self-role check in `updateStaff` |
| Exploitability | Requires a garage to create a custom role with Staff · Settings (default templates give it only to Garage Admins). No cross-tenant reach |
| Impact | Full control of a garage: billing, data export, staff, settings |
| Fix | New pure rules in `src/features/staff/rules.ts`: `adminChangeRefusal` (only a Garage Admin may give, remove, edit, deactivate, delete or reset the login of a Garage Admin) and `roleEditRefusal` (non-admins can't edit the admin role or their own role, or grant rights they lack). Applied to all nine actions. `updateStaff` refuses changing your own role |
| Status | **Remediated — Verified** |
| Verification | New integration test `tests/integration/security-role-escalation.test.ts` exercises all 12 escalation routes through the real server actions and checks the database is unchanged; it **fails with the rules switched off** and passes with them on. Unit tests in `tests/unit/staff-rules.test.ts`. Garage Admin and within-rights flows still pass |

### SEC-02 · Unused authentication routes bypass app controls — Medium

| | |
| --- | --- |
| Affected | `/api/auth/update-user`, `/change-email`, `/change-password`, `/delete-user`, `/request-password-reset`, `/forget-password`, `/reset-password`, `/send-verification-email`, `/verify-email` (Better Auth defaults) |
| Description | The app performs profile and password changes in its own validated, rate-limited, audited server actions and never calls these routes. They stayed reachable to any signed-in user: e.g. `update-user` could store an unvalidated `phone` or `image`, `change-password` changed a password without an activity-log entry |
| Fix | `disabledPaths` in `src/server/auth/auth.ts` (HTTP only; server-side `auth.api` calls are unaffected) |
| Status | **Remediated — Verified** |
| Verification | Against the local server: all listed routes return **404**; sign-in returns 200, `get-session` returns the session, a protected page loads (200); profile and password integration tests pass |

### SEC-03 · Vulnerable nested `zod` — Medium

| | |
| --- | --- |
| Affected | `@vercel/blob@2.9.0` → `@vercel/oidc@3.8.10` → `@vercel/cli-config@0.3.1` → `zod@4.1.11` (advisory: memory exhaustion on oversized constrained collections); reported as 4 high findings |
| Exploitability | Low: that copy only parses Vercel CLI configuration, not user input. The app's own `zod` is 4.6.7 |
| Fix | `package.json` `overrides`: `@vercel/cli-config` uses the root `zod` (4.6.7, same major) |
| Status | **Remediated — Verified** (`npm ls` shows 4.6.7; `npm audit`: 0 high) |

### SEC-04 · Image uploads trusted the declared type — Low

| | |
| --- | --- |
| Affected | `src/server/storage.ts`, `src/lib/images.ts`; garage icon/cover and brand asset uploads |
| Description | The type came from the browser; the bytes were not checked, so a non-image could be stored as `image/png`. Served from Vercel Blob's separate origin as an image, so impact was low |
| Fix | `contentMatchesType` checks PNG, JPEG and WebP signatures; SVG (Super Admin brand logos only) must be an SVG document with no script, event handlers, `javascript:`, entities or external links. Uploads failing the check are refused with a clear message |
| Status | **Remediated — Verified** (unit tests; upload integration tests pass) |

### SEC-05 · Development-tool advisories — Low

`typescript-eslint` / `minimatch` advisories fixed with a non-breaking `npm audit fix`. **Remaining:** 4 moderate advisories in `drizzle-kit`'s bundled `esbuild` (development-server issue). `drizzle-kit` is a CLI tool listed through `better-auth`, never in the runtime bundle, and the app doesn't use esbuild's server. **Status:** Partially Remediated; accept, and upgrade when `drizzle-kit` ships a fixed release.

### SEC-06 · Production data outside India — High (compliance)

The production Neon database was in **US East** at the time of this audit; since 8 Dec 2026 it is in **Singapore** (`quiet-cherry-82250960` since 15 Dec 2026), still outside India. No code vulnerability, but customer data residency and latency are affected, and the product's documents previously implied Mumbai. **Status:** Requires Manual Action (document 07, IMP-16; document 10, P-1). Make no data-residency claim until moved.

### SEC-07 · No database-level tenant enforcement — Medium

Isolation is enforced in application code on every query (verified, section 8) but not by the database: no row-level security, single-column foreign keys, and one database role owns the schema and runs the app. A future coding mistake would not be caught by the database. **Status:** Requires Manual Action / planned (document 08, sections 6.5, 6.8; DBR-01 – DBR-03).

### SEC-08 · No two-factor sign-in for console admins — Medium

A CarVolf console account can change any garage and enter support mode. Passwords alone protect it (rate-limited sign-in). **Status:** Vulnerable; fix proposed (Better Auth two-factor plugin; document 07, IMP-06).

### SEC-09 · No staging; manual migrations — Medium

Changes meet production data first; a forgotten or out-of-order migration could break the live app. Preview builds are correctly disabled (they would have used the live database). **Status:** Requires Manual Action (IMP-01, IMP-02).

### SEC-10 · Monitoring and recovery not demonstrated — Medium

Sentry activates only with a DSN (production setting unconfirmed); no uptime monitor confirmed on `/api/health`; failed sign-ins and refused authorisations are not centrally alerted; the daily backup job's schedule is unconfirmed and the restore drill has run only on synthetic data. **Status:** Not Tested / Requires Manual Action (IMP-09, IMP-11).

### Informational and low items (no change made)

| ID | Item | Recommendation |
| --- | --- | --- |
| SEC-11 | `/api/health` returns the deployed commit hash | Accept (used for deploy checks) or return it only with a header token |
| SEC-12 | CSP allows `'unsafe-inline'` scripts (needed for streamed RSC without nonces; no remote scripts allowed) | Accept; revisit if nonces become compatible with partial prerendering |
| SEC-13 | Password policy is 8 characters minimum, no breached-password check | Add a length of 10+ and Better Auth's breached-password plugin when an outbound call is acceptable |
| SEC-14 | Sign-in throttling was per IP only (5/min) | **Remediated — Verified:** per-account limit of 10 attempts per 15 minutes (key = SHA-256 of the email, so no addresses are stored), Better Auth `before` hook in `src/server/auth/auth.ts`; the sign-in form shows the wait. Tested: attempts 1–10 from ten different IPs allowed, 11th refused with 429; other accounts unaffected |
| SEC-15 | Local `.env.local` held a `VERCEL_OIDC_TOKEN` from an earlier `vercel` CLI run | **Remediated:** line removed from the worktree's `.env.local` (the main checkout's `.env.local` never had it). Remaining local keys are all used by development |
| SEC-16 | `backups/` (git-ignored) holds JSON exported from production: record ids and document numbers only, no personal data | Keep out of git; delete when no longer needed |
| SEC-17 | Building with a development `.env.local` fails env validation in production mode (by design) | Merge branch `Sufiyan/lazy-env-build` (document 07, IMP-12) |

## 4. API security inventory

### 4.1 Route handlers (19)

| Path | Method | Auth | Authorisation | Tenant scope | Rate limit | Status |
| --- | --- | --- | --- | --- | --- | --- |
| `/api/auth/[...all]` | GET, POST | Better Auth | — | — | DB-backed per path | Pass (after SEC-02) |
| `/api/health` | GET | None (public by design) | — | — | Platform | Pass; returns `status`, `db`, `schema`, `version` only |
| `/api/notifications` | GET | Session | Signed-in member | Own user and garage | — | Pass |
| `/api/notifications/feed` | GET | Session | Signed-in member | Own user and garage | — | Pass |
| `/(garage)/*/export` (15: completed, customers, delivery, estimates, parts, purchase orders, suppliers, invoices, job cards, overview, payments, QC history, RWR, staff, vehicles) | GET | Session | Module · Export | Active garage (+ branch) | 20 per 10 min per user; audited; 5,000-row cap | Pass |
| `/admin/garages/export` | GET | Session | Console `garages` area | Cross-tenant by design (console) | Per user | Pass |

### 4.2 Server actions (161 in 43 files)

Every exported action was checked by an automated inventory: 143 call a guard directly (`assertCan`, `assertPlatform`, `assertGarage`, `getContext`) and 18 through a local wrapper (`run()`, `guard()`, `runVerify()`, `runLifecycle()`, `me()`), all reviewed by hand. One action is public by design: `setPasswordFromInvite` (the one-time token is the credential; 256-bit, stored SHA-256-hashed, consumed atomically, rate-limited per IP and per user, signs out every session).

| Group | Guard | Status |
| --- | --- | --- |
| Garage modules (check-in, inspections, estimates, job cards, QC, delivery, RWR, customers, vehicles, invoices, payments, inventory, suppliers, POs, staff, roles, branches, settings, garage profile, subscription, notifications) | `assertCan(module, right)` on the server | Pass |
| Gate verification | Delivery · Edit + per-user and per-pass limits + 5-attempt lock | Pass |
| Console (garages, approvals, plans, features, masters, admins, branding, support) | `assertPlatform(area)`; Super-Admin-only actions `{ superAdmin: true }` | Pass |
| Account (profile, password, sign out others) | Signed-in user; current password required; rate-limited | Pass |

### 4.3 Required authorisation checks

| # | Check | Result | Evidence |
| --- | --- | --- | --- |
| 1 | Logged-out users can't reach private data | Pass | Proxy redirect (production: `/invoices` → 307 `/login`) plus DAL in every page/action/handler |
| 2 | Garage A can't read Garage B records | Pass | Tenant-scope guardrail; cross-tenant integration test; manual review of child tables (section 8) |
| 3 | Garage A can't modify Garage B records | Pass | Same; services lock rows with `garage_id` |
| 4 | Garage Admins can't reach Super Admin functions | Pass | Console requires `platform_admin`; no garage path writes it |
| 5 | Finance roles can't perform admin operations | Pass | Per-module rights; staff/settings rights not in the Accountant template |
| 6 | Manipulated requests can't call restricted functions | Pass | Server-side rights on every action |
| 7 | Changing IDs doesn't expose other records | Pass | IDs always combined with the active garage, or with a parent already verified |
| 8 | Direct database access can't bypass controls | Not Applicable / Partial | No client database access exists (no Supabase, no public DB API). The database itself doesn't enforce tenancy (SEC-07) |

## 5. Database security assessment

| Item | Finding |
| --- | --- |
| Exposure | Database reachable only from the server (connection string in Vercel environment). No public data API, no RPC, no views, no `SECURITY DEFINER` functions, no triggers |
| Row-level security | **Not enabled on any of the 69 tables** (verified in the migration snapshot). Acceptable today because no client talks to the database; recommended as a backstop (SEC-07) |
| Tenant tables | 36 tables carry `garage_id NOT NULL` and are filtered on every query (guardrail test); `activity_log` and `attachment` have it nullable (platform rows); 10 child tables inherit through parents (reviewed: every write to a child row is preceded by a lookup that pins it to the verified parent) |
| Global tables | Identity (Better Auth), platform and masters: written only by the auth library or console actions with `assertPlatform` |
| SQL injection | All queries through Drizzle with parameters. Three `sql.raw` uses: fixed table/column names from a code map, a constant time zone, a numeric constant. **Pass** |
| Privileges | One role owns the schema and runs the app (SEC-07 recommends separate migration and runtime roles) |
| Sensitive columns | Passwords hashed (Better Auth); invite and verification tokens hashed; gate OTP HMAC-hashed with constant-time compare; ID proof stored as last 4 only; bank account numbers masked in UI and excluded from exports; salary visible only with Staff · Settings and redacted in the audit log |
| Audit | `activity_log` written in the same transaction as each change; guardrail test checks coverage |

Table-by-table detail: document 08 (sections 5 and 6) lists every table with its tenant scope.

## 6. Supabase

Supabase is **not used**: no Supabase packages, clients, keys, project configuration, storage buckets or RLS policies exist. It appears only as an example host in `.env.example`. Section 3 of the request (Supabase/RLS) is answered with the PostgreSQL equivalents in section 5 and SEC-07.

## 7. Secret exposure assessment

| Check | Result |
| --- | --- |
| Tracked files | No real credentials. Connection strings found are local test values (`127.0.0.1`/`localhost`) in CI, e2e, perf scripts and docs |
| Git history (all branches) | No Neon, Vercel Blob, Sentry, AWS, GitHub, Stripe or private-key patterns |
| `.env*` | Git-ignored (`.env*`, `!.env.example`). `.env.example` holds placeholders only |
| `NEXT_PUBLIC_*` | Only `NEXT_PUBLIC_SENTRY_DSN` and `NEXT_PUBLIC_SENTRY_ENVIRONMENT` (public by design) |
| Browser bundle | Production build scanned: no secret values, no connection strings, no server-only modules. Better Auth's client contains variable *names* in a runtime lookup that returns nothing in the browser |
| Source maps | None published in `.next/static`; production `…/main.js.map` returns 403 |
| API responses | Health returns no configuration; errors return a reference digest only |
| Logs | Structured logger forbids secrets and PII; Sentry events scrubbed (`scrub.ts`) |
| Local machine | `.env.local` contains `VERCEL_OIDC_TOKEN` (SEC-15) |

No credential needs rotation.

## 8. Multi-tenant isolation assessment

| Scenario | Method | Result |
| --- | --- | --- |
| A reads B's customers, vehicles, invoices, payments, estimates, job cards, inventory, suppliers, POs, staff | Static tenant-scope guardrail over every query of the 36 tenant tables; DAL resolves the garage server-side | Pass |
| A modifies or deletes B's estimates, invoices, deliveries, customers, vehicles | `security-cross-tenant.test.ts` (services and server actions; database snapshot unchanged) | Pass |
| A changes B's child rows (lines, tasks, items, allocations) by ID | Manual review of all 18 writes to child tables | Pass |
| A uses B's IDs inside a form (role, branch, part, supplier, customer, bay, engineer) | Reviewed: each referenced ID is loaded with the active `garage_id` | Pass |
| Forged garage, branch or support cookie | `loadContext` only selects among memberships/assigned branches; support cookie honoured only for a live Super Admin | Pass |
| A reaches B's files | Only public brand images exist; private files are not implemented | Not Applicable |
| Cross-tenant search and exports | Exports reuse garage-scoped list queries | Pass |
| Branch-level access | Lists filtered by the active branch; branch chosen only from allowed branches | Pass |
| Direct database access | Not possible from clients; no DB-level enforcement (SEC-07) | Partial |

**No isolation test failed.**

## 9. Authentication assessment

| Area | Finding | Status |
| --- | --- | --- |
| Registration | Self sign-up disabled in production; garages created by CarVolf; staff by invite | Pass |
| Login | Email + password; 5 attempts/min per IP; `next` redirect accepts same-site paths only | Pass (see SEC-14) |
| Sessions | HttpOnly, SameSite=Lax, Secure with `__Secure-` prefix on HTTPS; 7-day expiry, daily refresh; 5-minute signed cookie cache; membership re-checked on every request, so deactivation takes effect immediately | Pass |
| Logout / other devices | Sign out; "sign out other devices"; password change revokes other sessions; set-password revokes all | Pass |
| Password reset | No email reset (no provider); admins issue one-time links (72 h, 256-bit, hashed, single use) | Pass; email flow pending |
| Forced change | Temporary passwords force `/change-password` on every guard | Pass |
| Roles | Rights on the server; per-person overrides can't target yourself or admins; Garage Admin role protected (SEC-01 fixed) | Pass after fix |
| Platform admins | Separate `platform_admin`; can't change own role or disable self; last Super Admin protected; no 2FA (SEC-08) | Partial |
| Support mode | Super Admin only; re-checked live each request; logged; visible banner | Pass |

## 10. Frontend security assessment

| Item | Finding |
| --- | --- |
| Business logic | On the server (server components and actions); the client holds UI state only |
| Authorisation in the UI | Cosmetic only; every action re-checks on the server |
| Data sent to the browser | Pages render server-side; bank numbers masked; salary gated |
| `dangerouslySetInnerHTML` | Only for server-generated QR SVGs and chart style variables; no user content |
| Browser storage | `localStorage` used only for the theme preference |
| Debug output | Error details shown only in development; production shows a reference digest |
| Source maps | Not published |
| Reverse engineering | Client JavaScript can always be read; nothing secret or privileged lives there. Obfuscation is not recommended (no security value, harms debugging) |

## 11. Web application security (OWASP)

| Risk | Status |
| --- | --- |
| Broken access control | Pass after SEC-01 |
| Cryptographic failures | Pass: HTTPS + HSTS; hashed passwords, tokens, OTPs |
| Injection | Pass: parameterised SQL; CSV formula escaping |
| XSS | Pass: React escaping; CSP blocks remote scripts; uploads checked (SEC-04) |
| CSRF | Pass: server actions check origin; SameSite=Lax cookies; Better Auth trusts only its own origin |
| Clickjacking | Pass: `X-Frame-Options: DENY`, `frame-ancestors 'none'` |
| Open redirect | Pass: `next` limited to same-site paths |
| SSRF | Not Applicable: the server fetches no user-supplied URLs |
| Path traversal | Pass: upload paths built from a fixed folder and a random name |
| Uploads | Type, size and content checked (after SEC-04) |
| CORS | No CORS headers: same origin only |
| Host header | Auth uses the configured `BETTER_AUTH_URL`, not the request host |
| DoS | Page sizes from a fixed list; exports capped and rate-limited; 4 MB action body limit; rate limits on public routes |
| Outdated components | 4 moderate advisories remain in a CLI tool (SEC-05) |
| Logging and monitoring | Partial (SEC-10) |

Production headers observed: CSP, `Strict-Transport-Security: max-age=31536000`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (camera self only), `Cross-Origin-Opener-Policy: same-origin`; no `X-Powered-By`.

## 12. Input validation

Every server action parses its input with a Zod schema (shared with the form) before any work, and rebuilds the database row from the parsed fields (no mass assignment). Money, quantities, dates, enums, lengths, phone, GSTIN, PAN, IFSC, registration and VIN formats are validated (document 05 lists every rule). IDs are checked as UUIDs and against the active garage. Duplicates are prevented by unique indexes and service checks. Uploads: see SEC-04.

## 13. Dependency assessment

| Before | After |
| --- | --- |
| 15 advisories: 4 high, 11 moderate | 4 moderate (all `drizzle-kit` → `esbuild`, CLI only) |

Versions: Next.js 16.4.6, React 19.3.0, Better Auth 1.7.22, Drizzle 0.45.4. No suspicious packages or install scripts beyond `fsevents` (macOS file watching).

## 14. Changes made in this audit

| File | Change |
| --- | --- |
| `src/features/staff/rules.ts` | `adminChangeRefusal`, `roleEditRefusal`, `ADMIN_ONLY` |
| `src/features/staff/actions.ts` | Garage Admin protection in create, update, status, delete and Reset Access; no self role change |
| `src/features/staff/role-actions.ts` | Role edit, reset, create-from and duplicate limited for non-admins |
| `src/server/auth/auth.ts` | `disabledPaths` for unused Better Auth routes |
| `src/lib/images.ts`, `src/server/storage.ts` | Content signature check; `ImageContentError` |
| `src/features/garage-profile/image-actions.ts`, `src/features/platform/branding/assets-actions.ts` | Show the content error to the user |
| `package.json`, `package-lock.json` | `overrides` for nested `zod`; non-breaking `npm audit fix`; removed unused direct dependencies `clsx` and `tailwind-merge` (replaced by `cn`) |
| `src/server/auth/auth.ts`, `src/server/rate-limit.ts`, `src/components/auth/auth-form.tsx` | Per-account sign-in limit (SEC-14) and its message |
| `.env.local` (local, git-ignored) | Removed the unused `VERCEL_OIDC_TOKEN` |
| `tests/integration/security-role-escalation.test.ts` | New: 3 tests, 12 escalation routes |
| `tests/unit/staff-rules.test.ts`, `tests/unit/images.test.ts` | New unit tests |

**Verification run:** type check clean; lint 0 errors (1 existing warning); **502 tests: 501 passed, 1 skipped**; production build succeeded (118 pages); local HTTP checks in SEC-02. **Not committed, not deployed.**

## 15. Production readiness checklist

| Item | Status |
| --- | --- |
| Server-side authorisation on every endpoint | Passed |
| Tenant isolation (application level) | Passed |
| Privilege escalation within a garage | Passed after SEC-01 (deploy required) |
| Unused auth routes closed | Passed after SEC-02 (deploy required) |
| No secrets in git, history or bundles | Passed |
| Security headers in production | Passed |
| HTTPS, secure cookies | Passed |
| Rate limiting on public and sensitive routes | Passed |
| Dependency advisories | Passed (4 moderate in a CLI tool accepted) |
| Upload validation | Passed after SEC-04 (deploy required) |
| Database-level tenant enforcement | Failed (SEC-07, planned) |
| Console admin 2FA | Failed (SEC-08) |
| Data residency in India | Failed (SEC-06) |
| Staging and automated migrations | Failed (SEC-09) |
| Error tracking, uptime monitoring, security alerting | Not tested (SEC-10) |
| Backup schedule and restore drill on production | Not tested (SEC-10) |
| Penetration test by a third party | Not tested |

**Verdict:** ready for a supervised pilot with a small number of garages once this audit's changes are deployed. Not yet ready for an open launch: complete SEC-06, SEC-08 and SEC-10 first, then SEC-07 and SEC-09.

## 16. Actions needing your approval

| Action | Why approval is needed |
| --- | --- |
| Commit and deploy the fixes (SEC-01 – SEC-05) | Changes production; run migrations first if any (none in this change) |
| Move the database to India | Production data migration with a maintenance window |
| Enable 2FA for console admins | Changes live authentication |
| Configure Sentry, uptime monitor, backup schedule | External accounts |
