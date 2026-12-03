# Security test report

Run on 3 Dec 2026 on a developer machine against throwaway PGlite databases (all migrations
0000–0028 applied fresh). No test ran against staging or production.

## Results

| Run | Command | Result |
|---|---|---|
| Baseline, garage (before changes) | `vitest run`, `APP_SURFACE` unset | 96 files passed, 1 skipped; **629 passed, 1 skipped** |
| Garage, after changes | same | 96 files passed, 1 skipped; **632 passed, 1 skipped** |
| Garage, after the second pass | same | 103 files passed, 1 skipped; **658 passed, 1 skipped** |
| Console (`apps/volfconsole`), after changes | `vitest run`, `APP_SURFACE=console`, fresh DB | 31 files; **191 passed** |
| Console, after the second pass | same | **191 passed** (one test first failed on a row another test left in the reused scratch DB; passed once removed, see below) |
| `@bms-carvolf/authorization` | `vitest run` | **40 passed** (incl. 3 new) |
| Typecheck | `tsc --noEmit` in both apps and the package | clean |
| Lint | `eslint` in both apps | 0 errors (1 existing `<img>` warning in garage) |
| Design rules | `check-design-rules.mjs` | OK |
| Production build, garage surface | `next build`, `APP_SURFACE=garage`, `NODE_ENV=production` | passed |
| Production build, console surface | `next build`, `APP_SURFACE=console` | passed |
| Dependencies | `pnpm audit --prod` | 1 moderate (dev tooling only, F-17) |

The skipped test is `perf-explain.test.ts`, which runs only when `PERF_DATABASE_URL` points at a performance database.

## Mutation checks (fix removed, test re-run)

| Fix | Test | With fix removed |
|---|---|---|
| Staff settings no longer bypasses the rights bound (F-01) | `security-role-escalation.test.ts` | failed |
| Role change bounded (F-02) | `security-role-escalation.test.ts` | failed (found the gap before the fix) |
| Super Admin guard on garage details (F-04) | `platform-garages.test.ts` | failed |
| PO branch check (F-05) | `security-cross-tenant.test.ts` | failed |
| Branch filter in the lock helpers (F-05) | `security-branch-scope.test.ts` | failed |
| Super-Admin-only invite links (F-06) | `platform-garages.test.ts` | failed |
| Rating link: closed-link refusal, re-share rotation, archived-garage filter (F-18), each removed in turn | `ratings-owner-emails.test.ts` | failed each time |
| Malformed-id guard (F-16, `decideLeave`) | `security-id-checks.test.ts` | failed |
| Garage two-step: console-admin skip, console-admin block, policy back to "off" (F-21), each in turn | `security-mfa-garage.test.ts` | failed each time |
| Safe redirect (F-03) | `safe-redirect.test.ts` | not re-run against the old code; the old check returned `/\t/evil.com` unchanged, which the test asserts resolves to this origin (checked separately: it resolves to `https://evil.com/`) |

## Coverage of the brief's 15 test categories

| # | Category | Where | Status |
|---|---|---|---|
| 1 | Unauthenticated access | `security-app-boundary`, `exports`, `invoices-payments` (route guard) | Covered |
| 2 | Unauthorised role | `security-role-escalation`, `exports`, `reports`, `platform-*` | Covered |
| 3 | Console/garage separation | `security-app-boundary`, `session-policy`, `surface` | Covered |
| 4 | Cross-tenant | `security-cross-tenant`, guardrail `tenant-scope` | Covered |
| 5 | IDOR | `security-cross-tenant`, `security-branch-scope` | Covered (garage level; branch level for POs and the job, job-card and invoice lock helpers) |
| 6 | Privilege escalation | `security-role-escalation`, `platform-admins` | Covered (extended 3 Dec) |
| 7 | SQL injection | No dedicated payload test; all queries parameterised, reviewed | Not tested dynamically |
| 8 | XSS | CSP unit test; no rendered-payload test | Partly |
| 9 | CSRF | Framework (Server Action Origin check); no test of our own | Not tested |
| 10 | Session expiry | `session-policy` (unit) | Partly (no time-travel integration test) |
| 11 | Session revocation | `security-revocation` | Covered |
| 12 | Password reset abuse | `security-set-password` (wrong, expired, reused, concurrent, per-person limit) | Covered |
| 13 | Rate limiting | `security-rate-limit`, `security-auth-events` | Covered |
| 14 | File upload validation | `images.test.ts`, `brand-images` | Covered |
| 15 | Information leakage | `security-env` (no values in errors), `security-event` (no secrets in audit rows) | Covered |

## Not run

- Browser end-to-end (`playwright`) suite: not run in this pass.
- Tests against the hosted staging environment.
- Runtime-role grants (`infrastructure/sql/runtime-role.sql`): needs a full Postgres; not executed.
- Load or DoS testing (out of scope; never against production).

## Test-data note

`subscriptions.test.ts` (both apps) leaves a state row (GST code 98) behind. On a reused database,
`platform-masters.test.ts` then fails to create its own state with that code. Not a product bug; the
fix is cleanup in `subscriptions.test.ts`.
