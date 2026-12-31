# Authentication security

Better Auth 1.7 (`apps/garage/src/server/auth/auth.ts`), one instance per deployment, configured by
`packages/authorization/src/session-policy.ts`. History of each control: `rbac-permission-matrix.md` §6.

| Requirement | How it is met | Status |
|---|---|---|
| Password hashing | scrypt N=16384, r=16, p=1, 64-byte key, random salt (`@better-auth/utils/password`). Minimum 8 characters | Met (scrypt rather than Argon2id/bcrypt; F-20) |
| Login and logout | `/api/auth/sign-in/email`, `/sign-out`; both audited | Met |
| Session expiry | Garage: 7 days, refreshed daily. Console: 30 min idle, 12 h maximum | Met |
| Revocation | Session row read on every request; deleting it ends access at once. Revoked on staff/admin disable, garage suspend/archive, password change, MFA reset | Met |
| Cookies | HttpOnly, SameSite=Lax, Secure with `__Secure-` prefix in production, host-only, separate name and signing key per app | Met |
| CSRF | Server Actions: Next.js Origin check. Better Auth: `trustedOrigins` = own origin only | Met |
| Password reset | Admin-assisted: a 256-bit single-use link (SHA-256 stored, 72 h, atomic consume) or a temporary password that only opens Change Password. Self-service reset is off until email is live | Partial (F-19, needs Resend) |
| Single-use reset tokens | `DELETE … RETURNING` in the same transaction as the password change | Met |
| Throttling / brute force | Per IP: 5 sign-ins/min. Per account: 10 / 15 min (keyed hash of the email). MFA: 5 wrong codes lock 15 min | Met |
| Credential stuffing | Per-account limit across IPs; audit events `sign_in_failed` / `sign_in_throttled` | Partial: no breached-password check (F-22) |
| Enumeration | Unknown email and wrong password answer the same; access refusal comes only after a correct password, with the same text for every reason | Met |
| Refresh tokens | Not used (server sessions) | n/a |
| Inactive accounts | Sign-in needs an active staff record (garage) or active admin record (console); re-checked on every request | Met |
| Suspension invalidates sessions | Same transaction as the status change (G5) | Met |
| MFA for privileged admins | TOTP + backup codes, mandatory for every console account; cannot be turned off; reset only by another Super Admin | Met for the console. Garage app: optional since 3 Dec (F-21): anyone can turn it on in My Profile; console admins' set-up stays the console's |

## Customers (off, not released)

Car owners sign in with Google or a one-time code sent to their email, through a separate Better Auth instance
(`docs/architecture/customer-api-v1.md` §2).

| Requirement | How it is met |
|---|---|
| Code storage | HMAC-SHA256 of address and code, keyed from `CUSTOMER_AUTH_SECRET`; the address beside it is hashed too |
| Google tokens | Checked on the server: RS256 signature by Google's keys, `iss`, `aud`, `exp`, `email_verified`. Each works once (keyed hash of the signed part, kept past its expiry), also for simultaneous requests (tested) |
| Identity | The verified email, or Google's `sub`. The mobile number is unchecked, not unique, and never used to sign in or find a record |
| Single use, wrong tries | Row lock while checking; 5 wrong tries, 5 minutes. Holds for simultaneous requests (tested) |
| Guessing across codes | 10 checks an hour per address, whatever code they are for |
| Email flooding and cost | 3 codes in 10 minutes and 8 a day per address; 20 in 15 minutes and 40 a day per IP; 80 a day in all, with a warning at 60 |
| Enumeration | Asking for a code answers the same for every address; one message for wrong, used, expired and locked codes |
| Session | 30 days from the last day of use, bearer only, ended by sign-out or account deletion |

## Console-specific policies

| Policy | Status |
|---|---|
| Public sign-up disabled | `disableSignUp` in production; no sign-up page. Outside production the endpoint stays open for local tooling |
| Super Admins not publicly creatable | Only through `infrastructure/scripts/bootstrap-production-admin.sh` (a person, with the owner DB URL) or by an existing Super Admin inviting |
| Only authorised admins invite console users | Invite, resend, update, disable, MFA reset: Super Admin only |
| MFA mandatory for Super Admins | Yes, for every console account |
| Recent authentication for sensitive operations | Password re-entry for MFA set-up and password change; console sessions expire after 30 idle minutes. Not required per operation (e.g. erase garage asks for the garage code, not the password) | Partial |

## Open items

- F-19: switch on self-service reset and email verification once Resend is configured.
- F-21: decided (optional). Revisit making it required for Garage Admins once most have it on.
- F-22: add a breached-password check (k-anonymity; sends a 5-character hash prefix to an external
  service, so it needs the owner's agreement).
- Consider step-up (password or code within the last 5 minutes) for erase garage, plan deletion and
  admin role changes.
