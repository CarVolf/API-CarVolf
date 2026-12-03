# Security remediation report

Date: 3 Dec 2026. Finding ids refer to `security-audit-report.md`. Every "Fixed" item has a test that
was run and passes. For F-01, F-02, F-04 and F-05 the test was also seen failing without the fix (see
`security-test-report.md` → Mutation checks); F-03 was not re-run against the old code.

## Fixed in code

### F-01, F-02: role assignment bounded by the actor's own rights

- `apps/garage/src/features/staff/rules.ts`: `canManageRole` now lets only a **Garage Admin** skip the
  "role within your own rights" rule. Before, any holder of the staff settings right did.
- `apps/garage/src/features/staff/actions.ts`:
  - `updateStaff` checks the **new** role against the actor's rights (it checked only the current one).
  - `issueLogin` (Give Login Access / reset) refuses a colleague whose role exceeds the caller's rights;
    the link signs in as that person.
- Staff list and detail pages pass the same actor shape, so the role picker offers only roles the
  person may assign (UI only; the server decides).
- Unchanged for the built-in roles: only Garage Admin has the staff settings right in the templates,
  and Garage Admins keep full control. Affected: custom roles that carry staff settings.
- Tests: `tests/integration/security-role-escalation.test.ts` (new case: wider role on create, on edit,
  login link for a wider colleague, self-deactivation via edit; database unchanged),
  `tests/unit/staff-rules.test.ts`. The F-02 gap was found by this test.

### F-10: deactivation through the edit form behaves like Deactivate

`updateStaff` refuses deactivating yourself and, when status moves to Deactivated, ends the
person's garage sessions in the same transaction (`revokeLostGarageAccess`, as `setStaffStatus`).

### F-03: open redirect after sign-in

- New `packages/authorization/src/safe-redirect.ts` (`safeRedirectPath`): rejects control characters
  and backslashes, parses the value against the page origin, keeps it only if the origin is unchanged,
  and returns the rebuilt path.
- Used by `auth-form.tsx` in both apps (replaces the string-only `safeNext`).
- Tests: `packages/authorization/test/safe-redirect.test.ts` (tab, newline, CR, `//`, backslash,
  absolute URLs, `javascript:`).

### F-04: locked garage details are Super Admin only

- `saveGarageDetails` uses `guard({ superAdmin: true })` (garage app and console copy).
- The garage overview page shows Edit Details to Super Admins only.
- Test: `tests/integration/platform-garages.test.ts` (an Admin with the Garages area is refused and
  nothing changes; a Super Admin still saves).
- Behaviour change: console Admins can no longer edit a garage's profile. Garage-side profile changes
  still go through Pending Approvals.

### F-05 (part): purchase orders only for the person's own branches

- `savePurchaseOrder` refuses a `branchId` not in `ctx.branches`; also no longer reads `input.intent`
  before validating input.
- Test: `tests/integration/security-cross-tenant.test.ts` (another garage's branch and an unknown
  branch refused, own branch passes the check, no PO written).

### F-11, F-12

- `src/lib/csv.ts` (both apps): leading whitespace before a formula character is escaped. Test in
  `tests/unit/invoices-payments.test.ts`.
- `next.config.ts` (both apps): `Strict-Transport-Security: max-age=31536000; includeSubDomains`.
  Test in `tests/unit/security-headers.test.ts`.

### F-07 (code side): optional least-privilege runtime connection

- `src/env.ts`: optional `DATABASE_APP_URL`; `src/server/db/index.ts` uses it when set, otherwise
  `DATABASE_URL` as today. Migrations keep using `DATABASE_URL_UNPOOLED` (owner).
- Backward compatible: unset means no change. Test in `tests/unit/security-env.test.ts`.

## Prepared, needs a person (production)

| Item | What to run | Rollback |
|---|---|---|
| F-07 runtime role | `database-security.md` → "Runtime role rollout" (staging first) | Remove `DATABASE_APP_URL`, redeploy |
| F-08 protect Neon `main` | `database-security.md` → "Branch protection" | Untick in Neon Console |
| F-09 sensitive variables | `vercel-security-configuration.md` → step 2 | n/a (only tightens) |

Not done by Claude: these change production infrastructure or handle credentials.

## Fixed in the second pass (3 Dec 2026, after the owner's decisions)

### F-05: branch scope on changes

`apps/garage/src/server/db/record-scope.ts` adds `RecordScope`: a person's context (garage plus
`ctx.branches`) or a bare garage id for system code. `lockJob` (jobs/service.ts), `lockWorkOrder`
(job-sheets/service.ts) and `lockInvoice` (invoices/billing.ts) take it and add
`branchId IN (their branches)` (work orders through their job). All 37 call sites in check-in,
job cards, estimates, inspections, QC, delivery, RWR and invoices now pass the context. Garage Admins
and staff without assignments carry every branch in `ctx.branches`, so nothing changes for them.
Payments are per customer, not per branch, and stay garage-scoped. Not done: the guardrail that
would flag a new lock helper without a branch filter.
Test: `tests/integration/security-branch-scope.test.ts`.

### F-06: owner set-password links for Super Admins only

`createGarageAction` and `resendOwnerInvite` return the link to Super Admins only. An Admin sees
where it was emailed, or, without email, that a Super Admin must resend it. Both apps.
Test: `platform-garages.test.ts` → "shows the owner's set-password link to Super Admins only".

### F-13: Blob URLs pinned to this project's store

`inOurBlobStore` (storage.ts, both apps) accepts only `https://<storeId>.public.blob.vercel-storage.com`,
the store id read from `BLOB_READ_WRITE_TOKEN` the way `@vercel/blob` reads it; no credentials or port.
Test: `tests/unit/security-blob-host.test.ts`.

### F-16: malformed ids

`isUuid` and `GONE_RESULT` in `src/lib/validation.ts`; the 18 actions found, plus the two rating share
actions, refuse a malformed id before any query with "This record no longer exists".
Test: `tests/unit/security-id-checks.test.ts`. Debt: about ten older files still carry their own
copy of the UUID regex.

### F-18: rating links (decision: 1 day, lock, keep without login)

Migration `0031_rating_link_expiry` adds `job_rating.expires_at` and `wrong_attempts` (additive,
safe to apply on deploy). A link takes a rating for 24 hours, by the database clock; 10 wrong
mobile-number answers lock it (counted under the row lock, so parallel guesses can't skip the
limit). Sharing an expired or locked link again gives a new token and a new day; the old token stops
working. Links made before this change have no expiry and count as expired: re-share to get a new
one. Archived garages' links stop working. The page says when a link has expired. Review of the rest:
token format checked, per-IP and per-link rate limits, one rating per visit. F-14 (share under the
view right) and F-15 unchanged, as decided.
Test: `ratings-owner-emails.test.ts` → "closes a rating link after a day or 10 wrong mobile numbers".

### F-21: optional two-step sign-in on the garage app

`sessionPolicy("garage").mfa` is now `"optional"`. The two-factor plugin runs on the garage app
(issuer "CarVolf Garage"). Anyone in a garage can turn it on in My Profile and off again with their
password (`mfa_disabled` in `security_event`). The sign-in form already handled the code step.
CarVolf console admins are the exception: each app encrypts authenticator secrets with its own
derived key, so the garage app can't check a code the console set up. The garage app therefore
signs them in with the password as before, refuses `/two-factor/*` for them, and shows "Set in the
CarVolf Console" in My Profile. `inviteAdmin` clears any garage-made set-up when someone becomes a
console admin, so the console's required set-up takes over. Recovery for garage staff: backup codes;
otherwise see `security-operations-guide.md`.
Test: `tests/integration/security-mfa-garage.test.ts`. The mobile sign-in route
(`/api/v1/auth/sign-in`, separate change) answers `two_factor_required` for such accounts.

## Not changed, and why

| Finding | Reason |
|---|---|
| F-14, F-15 | Kept by decision (3 Dec 2026) |
| F-17 | `esbuild` via `drizzle-kit` tooling only; waits on a `drizzle-kit` release |
| F-19 | Needs Resend (`RESEND_API_KEY`, `EMAIL_FROM`, verified domain) |
| F-20 | scrypt is acceptable; switching needs a rehash migration |
| F-24 RLS | See `database-security.md` |

## Console copy (`apps/volfconsole`)

Ported in the same change: `staff/rules.ts`, `lib/csv.ts`, `auth-form.tsx`, `next.config.ts`,
`saveGarageDetails` guard, garage overview page, staff-rules unit test; in the second pass,
`server/auth/auth.ts` (two-step hooks), `storage.ts` (F-13), the F-06 link rule and the `inviteAdmin`
reset. The console copy has no rating, customer or inventory code. Not deployed yet (production
builds `apps/garage` for both hosts).
