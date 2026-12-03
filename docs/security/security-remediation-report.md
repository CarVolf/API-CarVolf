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

## Not changed, and why

| Finding | Reason |
|---|---|
| F-05 (rest): branch scope on writes | About 50 call sites across jobs, job cards, invoices, estimates, inspections, QC and delivery; ties in with the open G7 decision. Proposed design below |
| F-06 owner invite link to Admins | Today the link is the only delivery channel (no email provider), and Admins onboard garages with the same links from the wizard. Restricting it changes onboarding: owner's decision (with G9) |
| F-13, F-16, F-17 | Low impact; listed for a later pass |
| F-14, F-15, F-18, F-21 | Product decisions |
| F-19 | Needs Resend (`RESEND_API_KEY`, `EMAIL_FROM`, verified domain) |
| F-20 | scrypt is acceptable; switching needs a rehash migration |
| F-24 RLS | See `database-security.md` |

### Proposed design for F-05 (not implemented)

Give the record loaders the context instead of a bare `garageId`: `lockJob(tx, ctx, id)` and the
same for work orders, invoices, estimates, inspections, QC and gate passes, filtering
`branchId IN ctx.branches` along with `garageId`. Garage Admins and (until G7 is decided) staff with
no assignments keep every branch, so nothing changes for them. Extend the tenant-scope guardrail
(`tests/guardrails/tenant-scan.ts`) to flag a lock helper without a branch filter, and add a
branch-isolation integration test alongside `security-cross-tenant.test.ts`.

## Console copy (`apps/volfconsole`)

Ported in the same change: `staff/rules.ts`, `lib/csv.ts`, `auth-form.tsx`, `next.config.ts`,
`saveGarageDetails` guard, garage overview page, staff-rules unit test. Not deployed yet (production
builds `apps/garage` for both hosts).
