# Customer API v1

Status: built 31 Dec 2026, off, not released. For the customer website (`apps/customer` in BMS-CarVolf) and the Android app. The product design is BMS-CarVolf's `docs/architecture/customer-app.md`; this document covers the API. Fields and answers are in `apps/api-carvolf/openapi.json`.

Car owners sign in with a mobile number and one-time code, keep their vehicles, find a garage, register with it, request an appointment, and follow or cancel it. Only the garage confirms.

## 1. Where the code is

| Part | Place |
|---|---|
| Routes | `apps/api-carvolf/src/app/api/customer/v1` |
| Wrapper: switch, token, name, rate limit, error cleaning | `packages/core/src/server/api/customer-handler.ts` |
| Sign-in and codes | `packages/core/src/server/customer` |
| Rules and queries | `packages/core/src/features/customer-app` |
| Repeated requests | `packages/core/src/server/api/idempotency.ts` |

Status, opening-hours and time rules come from `features/appointments/schemas.ts`, the same ones the garage's screens use. Conventions follow [mobile-api-v1.md](mobile-api-v1.md) section 4, except that times are India time without a zone (`2027-01-02T10:00`), as the apps' contract has them.

## 2. Sign-in

A second Better Auth instance with its own secret (`CUSTOMER_AUTH_SECRET`) and tables (`customer_account`, `customer_session`, `customer_auth_account`, `customer_verification`). A customer token can't resolve to a staff user, nor a staff token to a customer.

- **Bearer only.** Cookies are never read or set. The website keeps the token in its own HttpOnly cookie on its server.
- **Its HTTP handler is mounted nowhere**, so the plugin's other endpoints (password sign-in, password reset, change number) don't exist. A guardrail test checks this.
- **CarVolf issues the codes.** The phone-number plugin saves its own in clear text before calling `sendOTP`, so its send endpoint is never used. `codes.ts` stores a keyed hash of the number and of the code, in one row per number. Checking locks the row, so a code works once and wrong tries are all counted, even in parallel.
- **The account** gets a random address at `customer.carvolf.invalid`, because Better Auth needs one. The name is empty until the customer gives it; until then only `/me` and sign-out answer.
- **Consent.** The first name must come with `consentVersion`, which is stored with the time (`consent_version`, `consent_at`). Without it `PATCH /me` answers 422. The website holds the wording. A later change of name doesn't need it.
- **Sessions** last 30 days from the last day of use.

| Limit | Value |
|---|---|
| Code lifetime | 5 minutes |
| Wrong tries for one code | 5 |
| Codes sent to a number | 3 in 10 minutes, 8 a day |
| Codes checked for a number, across codes | 10 an hour |
| Per IP address | 20 codes sent and 40 checked in 15 minutes |
| Signed-in requests | 120 a minute for an account |

**Whose address.** The website calls from its own server, so it sends the visitor's address in `x-carvolf-client-ip` and `CUSTOMER_WEB_KEY` in `x-carvolf-web-key`. The address counts only with the right key, compared in constant time, and only for the two per-address limits above. With no key set, one under 32 characters, a wrong one or a malformed address, the request's own address is used. The website must take the visitor's address from its platform, not from a header the browser can write. The Android app sends neither header.

**SMS.** `server/notify/sms.ts` has no production provider. In production, asking for a code answers `503 sms_unavailable` before a code is made. Elsewhere the code is printed in the server's console.

## 3. Endpoints

| Method and path | `CustomerApi` call |
|---|---|
| `POST /auth/code` | `requestCode` |
| `POST /auth/verify` | `verifyCode` |
| `POST /auth/sign-out` | `signOut` |
| `GET /me` | `session` |
| `PATCH /me` | `saveName` |
| `DELETE /me` | `deleteAccount` |
| `GET /vehicles`, `POST /vehicles` | `vehicles`, `addVehicle` |
| `DELETE /vehicles/{id}` | `removeVehicle` |
| `POST /vehicles/{id}/current` | `makeCurrent`; answers with the list |
| `POST /garages/search` | `searchGarages` |
| `GET /garages/{id}` | `garage` |
| `GET /garages/recent` | `yourGarage` |
| `POST /garages/{id}/registration` | Registering without a request |
| `GET /appointments`, `GET /appointments/{id}` | `appointments`, `appointment` |
| `POST /appointments` | `requestAppointment` |
| `POST /appointments/{id}/cancel` | `cancelAppointment` |

The `message` of an error is written for the customer and can be shown as it is. For the apps' `DataError`: 404 is `not_found`; 409, 422 and 429 are `rejected`; 500 and 503 are `unavailable`; 401 means sign in again.

## 4. Which garages appear

All of these, checked in one place (`findBookable`) for search, details, registering and booking:

- status `trial` or `active`;
- Online Bookings switched on by the garage;
- the `appointments` module on for the garage, which only CarVolf does in Garage Features;
- at least one active branch.

A garage that fails one answers 404 everywhere, by id too. `publicListing` isn't used: it is on by default, so no garage chose it.

The details describe the main branch. `branches` lists them all, and a request may name one; without one the main branch is booked, whichever branch the search matched.

**Services** come from the garage's own list when it uses one (`job_services`), without those it switched off or hid from customers. `services` holds everything offered at any listed branch, and each branch's `serviceIds` says which it does. A request is checked against the chosen branch: a service it doesn't do is refused, and a branch with no services needs a description of the problem.

**Prices** are sent only while the garage has Service Prices (`showPrices`) on in its preferences; it is off by default. Otherwise `pricePaise` is `null`. Garages enter prices before GST, so `priceIncludesTax` is sent beside each: when it is false, tell the customer that GST is extra. A price of 0 is what the garage typed.

## 5. Requests

- Always `requested`. A past time, closed hours, a holiday, or a service no longer offered is refused with the reason.
- Requesting registers the customer with the garage if they aren't. A customer the garage declined or removed is refused, without its reason.
- Limits: 5 requests waiting for a customer, 10 requests a day for a customer, 50 a day for a garage, 10 new registrations a day for a customer. A customer is counted by number, so deleting the account doesn't start the count again. Refused requests don't count.
- `POST /appointments` needs an `Idempotency-Key`: a new UUID each time the customer sends the form, the same one when that attempt is retried. Repeats within 24 hours get the first answer, refusals included. The key is also kept, hashed with the account, on the appointment, so a retry after a crash finds it.
- The garage's staff with `appointments/view` get a notification for a new registration and for a new request, written in the same transaction. Customer changes are in the garage's activity log as "Customer (CarVolf app)".

## 6. Privacy

- A customer reaches an appointment only through their own registration (`customer_link.customer_account_id`). A mobile number the garage already has shows them nothing, and neither do visits the garage booked by phone, even after staff link them.
- Never returned: `notes`, staff names, the garage's customer or vehicle record, why it declined a registration, or why it cancelled. A decline reason for an appointment is returned; the garage's screen says so.
- Numbers, names and codes stay out of URLs and logs. Unexpected errors are cleaned before they are logged or sent to Sentry, because a failed query's message lists its values.
- Deleting the account cancels requested and confirmed appointments, then removes the sign-in, sessions, vehicles, registrations and stored answers. The garage keeps its jobs, invoices and appointments. An appointment holds the name and number given with it.
- Restoring a garage backup keeps registrations as they are today and links nobody to another record (tested). An appointment whose customer deleted the account since comes back as it was in the backup, open again and tied to no account; staff have to close it.

## 7. Differences from the apps' types

`CustomerApi` in `apps/customer/src/data/types.ts` came first, on sample data. A client maps these:

- `hours` is one opening and closing time with closed days. Garages set hours per day, so the API sends each day, and coming `holidays`.
- `BookingRequest` has no branch, and `Garage` no `branches`.
- `Appointment.vehicle` is `{ id, registration, name }`, as booked. `id` is null once the vehicle is removed.
- `Appointment` needs `cancelledBy`. The garage can cancel too, and its reasons aren't in `CancelReason`.
- `area` is the branch's second address line ("Area, landmark"); it is empty if the garage left it so.
- Types of work are matched to the profile's Services Offered (`CATEGORY_SERVICES` in `schemas.ts`).

**Not decided by the owner**

- A customer the garage declined or removed can delete the account, sign in again and ask again, because the refusal is on the deleted registration. Keeping it needs a keyed hash of the number for each garage.
- The garage isn't told when a customer cancels.
- Old appointments keep the name and number after the account is deleted.

## 8. Turning it on

1. BMS-CarVolf merges its schema and its garage deploy migrates production. **Deploying this repository before that breaks more than this API:** garage backups now read the `appointment` table and would all fail.
2. An SMS provider is added in `server/notify/sms.ts`, with DLT registration of the sender and message.
3. A person sets `CUSTOMER_AUTH_SECRET` (new, not a copy) and `CUSTOMER_API_ENABLED=true` on `api-carvolf`. If the secret is missing, short or repeats a staff one, only the customer routes fail.
4. The same person sets one new `CUSTOMER_WEB_KEY` on `api-carvolf` and on the website's project, never in a variable the browser can see (`NEXT_PUBLIC_`). Without it every website visitor shares one per-address limit.

Rollback: set `CUSTOMER_API_ENABLED` to `false`. Every route answers 404.

Expired rows in `customer_verification` and `api_idempotency` are removed when the next one is written.

## 9. Tests

`tests/integration/customer-api.test.ts` covers identities, codes, limits, isolation, hidden garages and the switch through the proxy and routes. `customer-http.test.ts` runs the whole journey against `next dev`. Both need `TEST_DATABASE_URL`, and the parallel cases need a real Postgres: PGlite runs one query at a time.
