# CarVolf CRM — Security Audit (read-only, source inspection)

Scope: all files in this project. No code, data or settings were changed. No runtime/penetration testing was done; there is no backend, database or deployed environment in the project to test.

## Architecture found
- Pure front-end prototype (Design Components + plain JS). **No server, no API calls, no database, no auth provider.** All data lives in the browser's `localStorage` (`carvolf-*` keys, `carvolf_*` keys).
- `docs/API_DOCUMENTATION.md` describes a *planned* REST API (JWT, `garage_id` tenant scope). None of it exists in the code, so none of it protects the current app.
- Third-party at runtime: icons fetched from `unpkg.com/lucide-static@0.469.0`. No other network calls. No secrets/API keys/tokens found in any source file, bundle, or JSON (searched for api keys, secrets, bearer/JWT, cloud keys, private keys).

## Verdict
**Not safe to deploy as a multi-user product in its current form.** Everything that makes it secure (login, roles, plan limits, tenant separation) is enforced only in the browser and can be bypassed by anyone with dev-tools. This is expected for a prototype, but it must be rebuilt server-side before real garage data is used.

## Findings

| ID | Severity | Status | Finding |
|---|---|---|---|
| F-01 | Critical | Confirmed | **Authentication is client-side only.** Access is granted when `localStorage["carvolf-auth"] === "1"` (`index.dc.html:1011`). Setting that key plus `carvolf-role=superadmin` in the console gives full admin access without a password. |
| F-02 | Critical | Confirmed | **Hard-coded credentials in source.** `login.dc.html:91-92` contains two real-format accounts (`jin@carvolf.com` / `Ji***`, `garage@carvolf.com` / `Ga***`) readable by anyone who opens the page source. Rotate if these are used anywhere real. |
| F-03 | High | Confirmed | **Plaintext passwords in storage and predictable defaults.** Staff (`carvolf-staff`), garage tenants (`carvolf-tenants-v1`) and admin users (`carvolf-admin-users-v1`) keep passwords unhashed in `localStorage`, compared in the browser (`login.dc.html`). Fallback passwords are guessable: admin users `CarVolf@666`, garages `<GarageName>@999`. |
| F-04 | High | Confirmed | **Authorization and tenant isolation are UI-only.** Role, admin permissions, garage permissions, active garage and plan are read from `carvolf-role`, `carvolf-admin-perms`, `carvolf-garage-perms`, `carvolf-active-garage`, `carvolf-active-plan` (`index.dc.html:1032-1060`). Editing these keys escalates privileges, switches to another garage, or unlocks plan-gated modules. All garages' data share one browser store, so there is no cross-tenant isolation. |
| F-05 | High | Likely | **Unencrypted personal and financial data in `localStorage`**: customers, vehicles, invoices, payments, staff, and (new) supplier bank account/IFSC and GST/PAN. Readable by any script on the origin and by anyone using the same browser profile. Logout removes some auth keys (`index.dc.html:1224`) but not the business data. |
| F-06 | Medium | Confirmed | **Account enumeration and no brute-force protection.** Login returns distinct messages ("account is disabled", "awaiting approval", "No password set for this staff account") and has no lockout or rate limit. |
| F-07 | Medium | Likely | **Third-party script/asset supply chain.** Icon SVGs are fetched from unpkg at runtime and inserted with `innerHTML` (`_ds_bundle.js:874-899`), pinned by version but without integrity (SRI) checks. A compromised CDN response would run in the app. |
| F-08 | Medium | Likely | **CSV formula injection.** CSV exports (Completed Jobs report, Work Orders, Inventory, POs) quote cells but do not neutralise leading `=`, `+`, `-`, `@`, so a customer or part name such as `=HYPERLINK(...)` executes when opened in Excel. |
| F-09 | Low | Unverified | **Forgot/Reset password** screens appear to be UI-only (no token issued or verified). Confirm when a backend exists. |
| F-10 | Low | Confirmed | **Uploads are validated only in the browser** (logo re-encoded to PNG, size/type checks client-side; PO and supplier documents keep file names only). Server-side validation will be required. |
| F-11 | Low | Confirmed | `window.open` for `wa.me`, Google Maps and `tel:` uses digits-only or `encodeURIComponent` input (good), but opens without `noopener`. |
| F-12 | Info | Confirmed | **XSS:** the Design Component runtime escapes `{{ }}` output; custom dialogs (`cv-tooltip.js`) escape title and message via `esc()`. No `eval`/`document.write` on user data. Runtime itself uses `new Function` for component logic (platform code, not user data). |
| F-13 | Info | Confirmed | No `postMessage` handling of user data in app code. No source maps shipped. |

## Coverage
- Secrets and configuration: inspected (none found beyond F-02).
- Authentication / sessions: inspected (F-01, F-03, F-06, F-09).
- Authorization / tenant isolation: inspected (F-04).
- APIs, database, RLS, storage buckets, Edge Functions: **not applicable, none exist**. Supabase/Firebase not used.
- Frontend: inspected (F-07, F-08, F-11, F-12).
- Business logic (prices, totals, status changes): all computed in the browser, so every total and status can be altered by the client. Cannot be assessed as a server control.
- Dependencies/CI/CD/infrastructure: no package manifest, lockfile, CI, or hosting config in the project, **not assessed**. No SAST/SCA/DAST tools were run.

## Fix priority (when a backend is built)
1. Move authentication to a server (hashed passwords, short-lived signed sessions, HttpOnly Secure SameSite cookies). Remove F-02 accounts from source and rotate them. Add lockout and uniform error messages.
2. Enforce role, permission, plan and `garage_id`/`branch_id` checks on every API call and database row (RLS or equivalent). Derive tenant and role from the verified token, never from client storage.
3. Store business data in a server database; stop persisting personal and financial data in `localStorage`; clear any cached data on logout.
4. Compute prices, GST, totals, payment status and status transitions on the server.
5. Neutralise CSV formula characters; validate uploads server-side; self-host or SRI-pin icon assets; add a Content-Security-Policy and other security headers on the hosting layer.

## Regression tests to add with the fixes
- Request any API route without a session, expect 401; with a lower-privilege session, expect 403.
- With two test garages, read/modify/export/delete garage B's records using garage A's session; expect denial every time.
- Edit `localStorage` role/garage keys in dev-tools; expect no change in server-side access.
- Export a record named `=1+1`; expect the cell to be prefixed (`'=1+1`).
- Submit 20 wrong logins; expect lockout/rate limit and identical error text.
