# Customer sign-in by email: schema handoff to BMS-CarVolf

Written 31 Dec 2026. BMS-CarVolf owns the schema; nothing under `packages/database` is changed here. Delete this document once the migrations are copied.

**State.** BMS-CarVolf already has the change, on the branch `Sufiyan/customer-self-service-app-ddead4` (commit `b396e35a`, migration `0061_loose_wiccan`). On 31 Dec it was on that branch only: not merged, not in production.

## What this API needs

| Change to the tables of `0059_melted_ben_urich` | Why | In `b396e35a` |
|---|---|---|
| Drop the unique constraint on `customer_account.phone_number` | Families share numbers, and anyone could block a number by typing it. Until then a second customer who gives the same number gets a 500 | Yes |

As SQL, on a database that already has those tables:

```sql
ALTER TABLE "customer_account" DROP CONSTRAINT "customer_account_phoneNumber_unique";
```

In `customer-identity.ts`: `phoneNumber: text()`, without `.unique()`.

Nothing else is required. The existing tables hold the rest:

- **Google's `sub`** goes in `customer_auth_account`: `provider_id` is `google`, `account_id` is the `sub`, and the row's `id` is `google:<sub>`, so the primary key keeps it to one row.
- **Used Google tokens** go in `customer_verification` beside the codes, with the `id` `google-token:<keyed hash>`. The primary key makes a token work once.

`b396e35a` also adds a unique index on `customer_auth_account (provider_id, account_id)` and a check that `email` is in small letters, and drops `phone_number_verified`. This API works with the index and the check, and doesn't write that column.

## When copying

- **Copy before releasing.** This repository's copy still lists `phone_number_verified`, and both the sign-in and Better Auth name every listed column. Against a database without it, sign-in and every signed-in request fail.
- **The migration numbers differ.** `0059` and `0060` here are the customer tables. In BMS-CarVolf those numbers are product lines and Detailing Studio, and the customer tables are all in `0061`. Replace the whole `src` and `drizzle` folders, as `packages/database/README.md` says, and make local and test databases again.
- **It brings more than this.** The copy includes the product line and Detailing Studio changes already on BMS-CarVolf's `main`.
- Remove the `alter table` line at the start of `tests/integration/customer-api.test.ts`.

## How it was tested without the migration

On a throwaway local Postgres 19, never a live database:

1. **This repository's own migrations.** The customer API test drops the constraint itself before it runs, so it also works on CI's database.
2. **BMS-CarVolf's schema.** `packages/database/src` and `drizzle` from `b396e35a` were put here temporarily, and a second empty database was migrated with them. `customer-api.test.ts` and `customer-http.test.ts` passed (90 tests), and the files were put back. The other tests were not run against that schema.
