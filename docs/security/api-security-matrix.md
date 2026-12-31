# API security matrix

Code: `apps/garage` (serves both hosts in production). Reviewed 3 Dec 2026. Every mutation is a
Server Action; Next.js checks the Origin header on every Server Action call (CSRF), and session cookies
are SameSite=Lax. "DAL" = `src/server/auth/session.ts`.

## Route handlers (26)

| Route | Method | Auth / guard | Tenant scope | Rate limit | Notes |
|---|---|---|---|---|---|
| `/api/auth/[...all]` | GET, POST | Better Auth; per-app session policy; sign-up off in production; 9 unused endpoints disabled | n/a | per IP (sign-in 5/min, others 100/min) + per account (10 / 15 min) | Origin checked against `BETTER_AUTH_URL` |
| `/api/health` | GET | public | none | none | Reports status, database and schema state (ok/down, ok/mismatch) and commit only |
| `/api/cron/archive-inspection-photos` | GET | `Bearer CRON_SECRET`, constant-time, refuses when unset | all garages (system job) | Vercel Cron | Skips on console |
| `/api/notifications`, `/api/notifications/feed` | GET | DAL (garage session) | `garageId` + own user | 120 / min per user | |
| `/api/customer/v1/auth/code`, `/auth/verify`, `/auth/google` | POST | public; answers 404 unless `CUSTOMER_API_ENABLED` | n/a | codes sent: 3 / 10 min and 8 / day per email, 20 / 15 min and 40 / day per IP, 80 / day in all; checked: 10 / hour per email, 40 / 15 min per IP, 5 wrong tries per code; Google: 40 / 15 min per IP | Codes and addresses stored as keyed hashes; same answer whether or not the account exists. Google tokens checked against Google's keys and accepted once. The website's server may name its visitor's IP with `CUSTOMER_WEB_KEY`; without the right key it is ignored |
| `/api/customer/v1/**` (12 other routes) | GET, POST, PATCH, DELETE | customer bearer token (own Better Auth instance); no cookies | the customer's own rows; garages only if bookable | 120 / min per account; 10 requests / day per customer (by email), 50 / day per garage | `POST /appointments` needs an `Idempotency-Key` |
| 17 garage CSV exports (`/(garage)/**/export`) | GET | `assertCan(module, "export")`; reports also need V on the source module | `garageId` (+ branch where the list is branch-scoped) | 20 / 10 min per user | Logged; formula-escaped (`lib/csv.ts`) |
| `/admin/garages/export` | GET | `assertPlatform("garages")` | platform | 20 / 10 min per user | Logged |
| `/admin/approvals/[id]/file` | GET | `assertPlatform("approvals")`, UUID check | platform | none | `nosniff`, `no-store`, RFC 5987 filename; type allowlist + magic bytes at upload |
| `/admin/emails/attachments` | POST | `assertPlatform("garages", { superAdmin })` | platform | none | Type/size allowlist, folder prefix without `..`, random suffix |

## Server Actions (52 files)

| Area | Files | Guard | Notes |
|---|---|---|---|
| Garage operations | check-in, jobs/next-step, inspections, estimates, job-sheets, qc, delivery, rwr, invoices, payments, service-parts, customers (2), vehicles | `assertCan(module, right)` with the right matching the operation | `garageId` from context on every query; referenced ids checked; zod on input. Branch scope applies to reads only (F-05) |
| Inventory | parts, part-in, purchase-orders, suppliers | `assertCan("inventory", …)` | PO branch must be one of the person's branches (fixed 3 Dec) |
| People | staff, role-actions, attendance | `assertCan("staff" / "attendance", …)` | Role assignment bounded by the actor's rights unless Garage Admin (fixed 3 Dec); Garage Admin role reserved to Garage Admins; nobody changes their own role |
| Garage settings | settings, numbering, branches, garage-profile (2), subscription | `assertCan(module, "settings" / …)` | Locked profile fields go to Pending Approvals |
| Own account | change-password, profile, two-factor | signed-in session; password re-entry for MFA set-up | Rate-limited; audited in `security_event` |
| Console | 18 files under `platform/**` | `assertPlatform(area, { superAdmin? })` | Super-Admin-only operations per `rbac-permission-matrix.md` §3, incl. locked garage details (fixed 3 Dec) |
| Public | `staff/set-password-action`, `ratings/public-actions`, `platform/owner-emails/unsubscribe-actions` | token (hashed / HMAC), no session | Reviewed in G8: single use, expiry, per-IP and per-token limits. Rating links since F-18: 1-day expiry, lock after 10 wrong answers, archived garages refused |

## Threat checklist

| Threat | Control | Status |
|---|---|---|
| SQL injection | Drizzle parameters; one `sql.raw` with constant names | No issue found |
| IDOR / cross-tenant | `garageId` from context; static `tenant-scope` guardrail; `security-cross-tenant.test.ts` | No issue found; branch writes open (F-05) |
| Broken access control | DAL guard first in every action and handler; `audit-coverage` guardrail | 4 issues fixed (F-01, F-02, F-04, F-05 PO) |
| Mass assignment | Explicit field lists; `garageId`, status, totals never from input | No issue found |
| XSS | React escaping; CSP without remote scripts; 8 `dangerouslySetInnerHTML`, all server-made QR SVG | No issue found |
| CSRF | Server Action Origin check; SameSite=Lax; Better Auth origin check | No issue found |
| SSRF | Only fetch to user-influenced URL is a HEAD to `*.public.blob.vercel-storage.com` (Super Admin) | Low (F-13) |
| Path traversal | Storage paths built server-side; `localPath` confines to the uploads folder; dev only | No issue found |
| Insecure deserialization | JSON only, validated by zod | No issue found |
| Open redirect | `safeRedirectPath` | Fixed (F-03) |
| File upload | Type allowlist + magic bytes + size; SVG only for Super Admin brand logos, script-free check; served from the Blob origin, not the app's | Malware scanning not available (documented) |
| Information disclosure | Errors return messages, never stack traces; env errors name variables, never values | Malformed ids give 500s (F-16) |
| Rate limiting | Postgres-backed, shared across instances | In place for auth, invites, exports, OTP, public pages; no generic per-user cap on ordinary garage actions |
