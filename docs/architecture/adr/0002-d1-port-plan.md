# ADR 0002: Porting the backend to Cloudflare D1

- Status: proposed. Groundwork, phase 0 spikes (§11) and phase 1 foundations (§12) done on branch `cloudflare-d1-api`
- Date: 2026-12-10, spikes 2026-12-11
- Related: ADR 0001 (modular monolith), `docs/architecture/mobile-api-v1.md`, `apps/api-carvolf-edge/README.md`

## Decision asked for

D1 was chosen as the database for an API on Cloudflare Workers. The schema is ported and generated
from `packages/database` (96 tables, tested on local D1). This ADR covers what the port still needs:
how business logic that depends on Postgres transactions keeps its guarantees on D1, in what order
the work happens, and what it costs next to the alternative.

**Recommendation:** keep one `packages/core`. Convert it, function by function, to a unit-of-work
interface that runs on both databases, and land every conversion on Postgres first so the
existing integration tests prove nothing changed. On D1, serialise each garage's writes in a
Durable Object and commit each unit of work as one guarded `batch()`. Don't fork the business
logic into the Worker.

Read §9 before approving. The port is roughly 5 times the work of keeping Postgres behind
Hyperdrive, and the extra work buys no feature.

## 1. What D1 can't do that the code relies on

Measured on 2026-12-10. The first column is `packages/core/src`; the console app's own copied code is
counted separately in the last row.

| Blocker | Measured | Where it matters |
|---|---|---|
| Interactive transactions | 178 `db.transaction()` calls | Every multi-step write |
| Row locks | 62 `.for("update")` | Stock, job stage changes, platform rows |
| Advisory locks | 8 `pg_advisory_xact_lock` | One invoice per job, part numbers, supplier names, garage codes, imports |
| Snapshot read | 1 `repeatable read` | Garage backup |
| Postgres-only SQL | `ilike(` 84, `::` casts 182, `now()` 117, `at time zone` 26, `date_trunc` 7, `to_char` 5, `hashtext` 8, `array_agg` 11, `json_agg`/`jsonb_agg` 8, `json_build_object` 4, `greatest(` 5, `string_agg` 3, `::json` 15, `::text[]` 4, `distinct on` 1; raw `.execute(sql)` 20 (8 are the advisory locks; 2 more in `apps/volfconsole`), plus `lock table` / `set local` in restore | Queries, reports, IST day boundaries, notification recipients |
| Next.js runtime | 29 files import `next/*`; 60 `"use server"` files | Sessions, cache tags, rate limit, email-after-response |
| Node-only packages | `pg`, `@vercel/blob`, `sharp`, `@sentry/nextjs` | DB client, uploads, image resize, errors |
| Raw SQL results | 252 typed `sql<T>` selects (23 `boolean`, 5 `Date`, the rest numbers and strings, some over quantity columns); 8 use `.mapWith` | On D1 these return raw stored values: thousandths, 0/1, epoch ms (§5) |
| Outside core | `apps/volfconsole/src`: 39 transactions, 29 row locks, 2 advisory locks, 24 `ilike`; `apps/api-carvolf/src`: 2 transactions; `apps/garage/src`: none | The console's copied platform code (ADR 0001) is in the same position as core |

Already portable, so not counted as work: `count(*) filter (where …)` (SQLite 3.30+),
`onConflictDoNothing` / `onConflictDoUpdate`, `.returning()`, partial and expression indexes,
CHECK constraints, and `->>` on JSON.

### What D1 does give us (verified on local D1, 2026-12-10)

- `db.batch([...])` runs as one transaction: if any statement fails, all of it rolls back.
- A batch can **abort itself on a condition**. Two forms both work:
  - an `INSERT ... SELECT ... WHERE NOT EXISTS (...)` into a table whose CHECK fails;
  - a `BEFORE INSERT` trigger calling `RAISE(ABORT, 'stale_read')`, which returns the reason as the error.

  The trigger form is the one to use, because the error names the reason.
- A batch is one query against the 1,000-queries-per-invocation limit. Each statement allows
  100 bound parameters and 100 KB of SQL, and the whole batch must finish within 30 s.
- **Quantities:** SQLite NUMERIC stored `'1.500'` as REAL, and `0.1 * 3 - 0.3` returned `5.5e-17`.
  The D1 schema now stores `qty()` columns as INTEGER thousandths, read back as decimal strings
  (`pg-shim.ts`), so `toMilli` and the CHECKs behave as they do on Postgres.

## 2. Classification of the 178 transactions

`apps/api-carvolf-edge/scripts/classify-transactions.mjs` parses `packages/core` with the TypeScript
compiler and follows each transaction's helper calls transitively. The full list is in the appendix.

| Bucket | Count | Meaning | Port work |
|---|---|---|---|
| A1 | 20 | Writes only, no reads inside | Stage the writes and commit. Near mechanical. |
| A2 | 1 | Reads, then writes; no read after a write | Reads outside, writes staged. Mechanical. |
| B | 42 | Calls helpers with `tx`, or reads after writing, but reaches no lock | Check each helper for read-your-own-writes, then restructure. |
| C | 115 | Reaches a row lock, an advisory lock, stock, numbering or the snapshot | Serialised unit of work plus guards (§4). |

What the 115 reach (they overlap): row lock 102, numbering 25, stock 21, advisory lock 20, snapshot 1.

The 39 transactions in `apps/volfconsole/src` are not in these buckets. The classifier only reads
core. Either move that code into core first (ADR 0001 already plans to remove the copies), or
classify it separately. The estimates in §7 assume it moves.

The classifier is a heuristic. Same-named functions merge, and calls made through an object
(`a.b()`) aren't followed. Each row is reviewed by hand when it is converted, not before.

## 3. Strategy: one core, two backends

### 3.1 The unit of work

Every write path in core changes from "open a transaction and do things in it" to "read, decide,
stage, commit":

```ts
interface UnitOfWork {
  read: ReadDb;                                 // committed state only; staged writes are not visible
  stage(...stmts: WriteStatement[]): void;      // queued, run at commit in order
  guard(reason: GuardReason, holds: SQL): void; // checked at commit; failure aborts everything
  afterCommit(fn: () => Promise<void>): void;   // email, push, cache tags
}

// One garage's writes run one at a time.
runForGarage<T>(garageId: string, fn: (u: UnitOfWork) => Promise<T>): Promise<T>;
// Global rows: garage codes, masters, platform admins, plans.
runForPlatform<T>(key: string, fn: (u: UnitOfWork) => Promise<T>): Promise<T>;
```

| | Postgres (today's production) | D1 |
|---|---|---|
| Serialisation | `db.transaction` + `pg_advisory_xact_lock(hashtext('garage:' + id))` | Durable Object per garage (§3.2) |
| `stage` | Queued, run at commit, **not** immediately | Queued, run in `batch()` |
| `guard` | `SELECT` check at commit; throw → rollback | Trigger `RAISE(ABORT, reason)` inside the batch |
| Commit | End of the transaction callback | One `db.batch([...stmts, ...guards])` |

**Where guards live.** On Postgres a guard is a `SELECT` checked at commit, and it needs no schema.
On D1 it needs one table (`_guard`) and a trigger that calls `RAISE(ABORT, new.reason)`. Phase 1
adds both as a D1-only custom migration (`drizzle-kit generate --custom`) in
`apps/api-carvolf-edge/migrations`. They aren't in `packages/database` and the schema drift check
doesn't cover them, so a test in `apps/api-carvolf-edge` will assert that they exist.

Staged writes are deferred on Postgres too. Code that reads its own staged writes then fails on
Postgres, where the integration tests run, instead of silently misbehaving on D1.

### 3.2 Serialising writes per garage on D1

- **`GarageWriter` Durable Object**, one per `garageId` (`idFromName(garageId)`). The Worker forwards
  the unit of work to it over RPC, and the DO runs the whole read-decide-commit sequence.
- **The lock is an explicit in-memory promise-chain mutex.** DO input gates cover the DO's own
  storage, not calls to D1, so they don't serialise anything here (Cloudflare's "Rules of Durable
  Objects"). A DO instance is single-threaded and unique per name, so the mutex holds across all
  requests for that garage.
- **`PlatformWriter` DO** (one instance per lock key) replaces the global advisory locks:
  `carvolf:garage_code` and `master:${key}`. It also covers the row locks on platform tables:
  admins, plans, branding, console settings and subscriptions.
- **Every writer has to go through the DO.** That includes:
  - the API routes;
  - crons, including the outbox drain and subscription expiry;
  - backup restore;
  - console and platform actions that write garage rows: approvals, support erase, subscription
    changes and provisioning.

  A writer that bypasses the DO breaks every guarantee. Guards (§4) are the backstop:
  - each stock and sequence update carries the value it read, as `WHERE on_hand = :seen`;
  - a guard aborts the batch when that row changed.
- **Lock order.** A unit of work takes at most one platform lock and one garage lock, in that
  order: platform first, then garage. It never takes them the other way round and never takes two
  garage locks. A DO that holds its mutex never calls a DO that comes earlier in that order. Work
  that touches several garages, such as plan changes applied to every garage on the plan, runs one
  unit per garage, queued, without holding the platform lock across them. The same order applies
  to the Postgres advisory locks in phases 1–2.
- **Reads that don't decide a write** (lists, details, reports) go straight to D1 from the Worker,
  with no DO hop.
- **Placement:** set the D1 location hint and the DO location hint to `apac`. Most traffic is in
  India.

## 4. Hard cases

### 4.1 Gap-free document numbers (25 transactions)

GST needs invoice numbers in sequence. Today `nextSequenceValue` takes a number with
`UPDATE ... RETURNING`, and a rollback gives it back.

On D1, under the garage lock:
1. Read `next_value`, then format the number in JS as today.
2. Stage `UPDATE document_sequence SET next_value = :n + 1 WHERE … AND next_value = :n`.
3. Stage the document insert.
4. Add a guard that `next_value = :n + 1`.

If anything in the batch fails, the sequence doesn't move. The guarantee is the same as today:
no gaps and no duplicates.

### 4.2 Stock (21 transactions)

`lockLevel` becomes a plain read under the garage lock. `writeLevel` stages
`UPDATE stock_level SET on_hand = :new, reserved = :newReserved WHERE … AND on_hand = :seenOnHand AND reserved = :seenReserved`,
with a guard on the row. The table CHECK `reserved >= 0` stays as the last line of defence.

A batch can't branch, so low-stock notifications are computed in JS before commit and staged as
notification inserts.

### 4.3 One invoice per job (advisory lock `invoice:<jobId>`)

The garage lock covers it. Also add, on Postgres and D1, a partial unique index on
`invoice(garage_id, job_id) WHERE status IN ('draft','issued')`. It turns the rule into a database
guarantee on both. It's additive, but first check production for duplicates that would block it.

### 4.4 Garage backup snapshot (`repeatable read`)

D1 has no snapshot isolation across queries.
- **Read:** run `createBackup`'s read under the garage lock, which blocks that garage's writes for
  the length of the read. Measure the read time on the largest garage first.
- **Storage:** move `garage_backup.data` (BYTEA, the newest few backups per garage) to R2. Keeping
  it in the database counts against D1's 10 GB limit and the 50 MB result-size limit.

### 4.5 Imports and bulk writes (imports, restore, delete-all)

- **Parameter limit:** each statement allows 100 bound parameters. Split the rows across several
  `INSERT` statements and keep them in **one** batch, so the import stays all or nothing.
- **Time limit:** a batch must finish in 30 s. Any import that can't fits that becomes a resumable
  job with a progress row, and its user-facing behaviour changes. That needs a product decision.
- **Restore:** `restoreBackup` replaces a whole garage. It needs the same 30 s check. If it doesn't
  fit, use a staging copy and swap it in.

### 4.6 Bucket B: reads after writes

The common shape: insert a row, then call a helper that reads it back, or reads a count that
includes it.

The fix is to carry the value forward rather than re-read it:
- IDs are app-generated UUIDv7, so the inserted row is already known in JS;
- pass it to the helper.

Helpers that enforce an invariant by re-reading inside the transaction become a guard. Examples:
`breaksLastAdmin`, `countsTowardStaffLimit`.

## 5. Postgres-only SQL

Add one module, `packages/core/src/server/db/dialect.ts`, used by every query. It picks the SQL
for the backend in use, so the same query text runs on both:

| Need | Postgres | D1 |
|---|---|---|
| Decoding `sql<T>` results | Driver returns pg types | Raw values: thousandths, 0/1, epoch ms. Add `.mapWith(column)` (or a `decode` helper in the dialect module) to every `sql<T>` over a quantity, boolean or timestamp column. `apps/api-carvolf-edge/test/d1.test.ts` shows both the bug and the fix. |
| Case-insensitive search | `ilike` | `like` (ASCII case-insensitive; names are mostly ASCII) |
| Now | `now()` | `NOW_MS` |
| IST day start | `date_trunc('day', now() at time zone 'Asia/Kolkata') …` | `unixepoch(date('now', '+330 minutes')) * 1000 - 19800000` (IST is fixed at +05:30) |
| Casts `::int`, `::date` | as is | `cast(… as integer)`, `date(…)` |
| `to_char`, `extract` | as is | `strftime` |
| `hashtext` locks | as is | removed; the garage lock replaces them |
| `array_agg`, `json_agg`, `json_build_object`, `string_agg` | as is | `json_group_array`, `json_object`, `group_concat`; results come back as JSON text, so decode them |
| `greatest(a, b)` | as is | `max(a, b)` (the two-argument scalar form) |
| `tx.execute(sql)` | as is | No `.execute` on D1's Drizzle database: `.run()` for writes, `.all()` for rows; `.rowCount` becomes `meta.changes`. Without this it throws a TypeError, as `.for` did. |
| `distinct on (...)` (1, master garage sync) | as is | No SQLite equivalent; rewrite with `group by` or a `row_number()` window |
| `lock table`, `set local statement_timeout` (restore) | as is | Removed: the garage lock and the 30 s batch limit replace them (§4.5) |

Timestamps on D1 are epoch milliseconds. Any raw SQL comparing them with a date string has to
convert first. Each such query needs a test.

## 6. Runtime: what the Worker can't import

- **Next.js plumbing:**
  - `next/cache` becomes a `CacheTags` port: no-op on the Worker, or KV invalidation;
  - `next/headers` becomes request context passed in;
  - `after()` becomes `ctx.waitUntil`.

  Services and queries are mostly clean: only 4 `queries.ts` files import `next/*`.
- **Auth:** Better Auth's drizzle adapter with `provider: "sqlite"` works on the D1 auth tables
  without changes (spike 2, §11). Each surface still needs its own secret.
- **`@vercel/blob` → R2**, and `sharp` → Cloudflare Images.
- **`@sentry/nextjs` → `@sentry/cloudflare`.**
- **Typing core against two schemas:** core is typed against the pg tables. The Worker bundle
  aliases `@bms-carvolf/database/schema` to the generated D1 schema, which has the same export
  names. Core still type-checks against pg, so D1 correctness rests on running the core
  integration suite against D1 (phase 4). Spike 1 (§11) showed the alias bundles and runs
  unchanged core code in workerd. It's a type-unsafe seam and has to stay visible as debt.

## 7. Phases

Estimates are engineer-weeks for one engineer who knows the codebase. Each phase ends with
`pnpm check` green, and with production on Postgres unchanged.

| Phase | Work | Exit criterion | Weeks |
|---|---|---|---|
| 0. Spikes | Bundle one real core service (`adjustStock`) into the Worker with the schema alias; Better Auth on D1; `GarageWriter` mutex under parallel load; backup-read time on the largest garage | All four work, or this ADR is revised | 1–1.5 |
| 1. Foundations, on Postgres | `UnitOfWork`, `runForGarage`/`runForPlatform` (advisory lock implementation), the dialect module, guards that throw the caller's own errors (`StockError` and similar), best-effort after-commit effects (durable ones staged as `outbox_event` rows), lock-wait logging | Integration tests green, the concurrency tests included on real Postgres. Lock waits can only be measured once phase 2 has callers. | 2–3 |
| 2. Convert transactions, on Postgres | Move the console's copied platform code into core (39 transactions). Then A1/A2 (21), B (42) and C (115) by feature: stock and numbering first, then job sheets, invoices and payments, delivery, attendance, platform. Add `.mapWith` to the 252 `sql<T>` selects as they are touched. | `db.transaction` count 0 outside `UnitOfWork` in core and the apps; tests green after each feature | 7.5–11 |
| 3. Worker runtime | D1 `UnitOfWork`, the DOs, auth, R2, Images, Sentry, cache-tag port, the API routes on Hono | Mobile v1 endpoints answer on local D1 | 2–3 |
| 4. Parity | Run core's integration suite against Miniflare D1 as well as Postgres; concurrency tests for stock, numbering and invoices; load test one busy garage | Same results on both; no lost updates under parallel load | 2 |
| 5. Data move and cutover | Neon → D1 export and import script (quantities to thousandths, timestamps to ms, bytea to R2); seed data; row-count and checksum comparison; reverse D1 → Neon script; staged cutover | Dry run on a Neon branch copy matches; rollback rehearsed | 1.5–2 |
| **Total** | | | **16–22.5** |

**Phases 1 and 2 change production behaviour in one way.** The garage-wide advisory lock
serialises every write in a garage, where today only writes to the same rows wait on each other.
Ordinary actions take milliseconds, so this shouldn't be noticeable. A long import or restore,
however, would block every other write in that garage until it finishes. Phase 1 logs lock-wait
time in production. Long jobs move to queued units before the lock is widened to them.

Phases 1 and 2 improve the code on Postgres whether or not the D1 cutover happens: explicit
units of work, deferred side effects and guards. If the plan stops after phase 2, nothing is
wasted.

## 8. Cutover, rollback and monitoring

- **Cutover:** freeze writes (maintenance flag in both apps), take the final export, import into D1,
  compare counts and checksums, switch traffic, then unfreeze. Expect the downtime to be roughly
  the export and import time. Measure it in the phase 5 dry run.
- **Rollback:**
  - Before unfreezing, rollback is a traffic switch back to Neon, with no data loss.
  - After unfreezing, new writes exist only in D1. Rollback then means running the reverse
    D1 → Neon script during a second freeze.
  - Keep Neon read-only and intact for 30 days, as was done with `lucky-mouse` on 8 Dec 2026.
  - Rehearse the reverse script in phase 5. Without it, there is no rollback.
- **Monitoring:**
  - D1 query duration and rows read (D1 analytics);
  - lock wait time per garage: the DO mutex on D1, the advisory lock on Postgres from phase 1;
  - guard aborts by reason (`stale_read`, `stock_changed`, `sequence_moved`), as a counter. Any
    nonzero rate means a writer is bypassing the DO;
  - batch failures;
  - Sentry.

## 9. Cost compared with Neon behind Hyperdrive

| | D1 port (this plan) | Keep Neon, Workers + Hyperdrive |
|---|---|---|
| Schema | Generated copy, quantities and enums enforced less strictly (README) | Unchanged |
| Business logic | 178 core + 39 console transactions restructured; 252 raw selects decoded | Unchanged |
| Postgres-only SQL | Dialect module and tests | Unchanged |
| Runtime (Next plumbing, Blob, sharp, Sentry) | Needed | Needed; same work as phase 3 minus the DOs |
| Data migration | Needed, with a reverse script | None |
| Estimate | 16–22.5 weeks | 3–4.5 weeks (phases 0, 3 and 4, slimmed) |
| Limits | 10 GB per database; one writer per database | Neon plan limits; compute 0.25 CU on Free today |

What D1 gives in exchange:
- one vendor;
- the database close to the Worker;
- per-request pricing with no compute to size.

Neon's Free-plan compute cap is the one concrete pressure on the current setup. A paid Neon plan
also removes it.

## 10. Open questions

1. **Production database size and largest tables.** This was not measured. Run this in the Neon
   console on `quiet-cherry-82250960` (`db-carvolf`), branch `main` (production was rebuilt empty on 15 Dec 2026, so measure once real data exists):
   `select pg_size_pretty(pg_database_size(current_database())), relname, pg_size_pretty(pg_total_relation_size(relid)) from pg_stat_user_tables order by pg_total_relation_size(relid) desc limit 10;` If production is near 10 GB, or `garage_backup` holds most of it, the
   plan changes: either move backups to R2 first, or use one D1 database per garage.
2. **Import sizes.** What is the largest inventory or master import? It decides whether §4.5 needs
   resumable jobs.
3. **Enums.** D1 doesn't reject unknown enum values. Add CHECK constraints generated from `enums.ts`
   (cheap, recommended), or accept app-only validation.
4. **Approval.** Proceed with phases 0–2 on Postgres now, which is useful either way, and decide on
   cutover after phase 0. Or reconsider the Hyperdrive path given §9.

## 11. Phase 0 results (2026-12-11)

Spikes 1–3 run locally with `pnpm --filter api-carvolf-edge test:spikes`, using wrangler's test
harness: the same bundler, aliases and workerd as `wrangler dev`, with a fresh local D1 per spike.
Nothing ran on a Cloudflare account.

| Spike | Result | What it changes |
|---|---|---|
| 1. Core's stock code in the Worker (`spikes/stock-worker.ts`) | **Holds.** `server/inventory/stock.ts` bundles with the schema alias: 1.07 MB, 179 KB gzipped, with no pg driver and no Next.js. It runs in workerd. Each change uncovered the next Postgres-only call. First, `.for("update")` doesn't exist on D1 query builders. With that made a no-op, raw `now()` fails. With `now()` rewritten, `adjustStock` and `reserveStock` give correct levels (`5.5`, then `3.5` available, stored as `5500`/`2000`). The low-stock path in `notify()` then fails on `array_agg`, `json_agg`, `json_build_object` and `::text[]`. | Confirms §3 and §5. The first count of the aggregate functions and of `.execute` was wrong (a search bug made them read 0), so §1 and §5 now list them. Expect each converted function to uncover its Postgres-only calls one at a time. The phase 4 parity suite finds them, not a grep. |
| 2. Better Auth on D1 (`spikes/auth-worker.ts`) | **Holds** with production's options. Email and password sign-up and sign-in work; a password hashed in Node (as production's hashes are) signs in on D1, so migrated users keep their passwords; `bearer({ requireSignature: true })` issues signed tokens and rejects unsigned ones; the session `app` field and `user.phone` are stored; the database rate limit returns 429 on the 6th failed sign-in; sign-out revokes the token. `twoFactor` loads and its table exists, but its TOTP enrolment and verification were **not exercised**. | Auth is not a blocker. Still open: run the two-factor flow; measure CPU per sign-in on a deployed Worker (password hashing; the Free plan allows 10 ms of CPU per request, the Paid plan 30 s by default); port the sign-in refusal and security-event hooks from `auth.ts`. |
| 3. `GarageWriter` mutex (`spikes/writer-worker.ts`) | **Holds.** 30 parallel read-decide-write increments: direct with no protection, all 30 report success but only 1–2 apply. Direct with a guard (`_guard` table plus a `RAISE(ABORT)` trigger), 1 applies and 29 abort, so nothing is lost silently. Through the DO, all 30 apply with none aborted, stable over 3 runs. Locally a unit takes about 8 ms (including an artificial 5 ms gap), and the 30th waited 222 ms. | Confirms §3.2 and the guard design. Per-garage throughput is one unit at a time: about 1 / (D1 round trips per unit). Measure that on Cloudflare, where the DO and D1 may be in different places (location hints, §3.2). |
| 4. Backup read time on the largest garage | **Not run.** It needs production-sized data, and the production size query (§10.1) hasn't been run. | Still open. It decides whether a backup can hold the garage lock (§4.4). |

**Exit criterion (§7):** spikes 1–3 hold, and spike 4 is blocked on data. The design stands, and the
estimates stand. The extra Postgres-only calls (aggregates, `.execute`, `distinct on`) are about
50 more call sites. They get fixed while their functions are converted, and they fit within phase 2's
range. Before committing to phase 1, settle spike 4 and measure CPU per sign-in on
a deployed Worker. Both need a person: one to run a query in the Neon console, one to deploy a
spike Worker.

## 12. Phase 1 results (2026-12-11)

Built in `packages/core`, purely additive: nothing in production calls it yet.

| Piece | Where | Notes |
|---|---|---|
| Unit of work | `server/db/unit-of-work.ts`, app runners in `server/db/units.ts` | The §3.1 contract. `u.read` is read-only at run time, not just in its type, so an unconverted helper handed it can't write. Staged writes are deferred, and **awaiting one throws**, so a function that would only work on Postgres fails in tests. Guards run in step order and throw the caller's error. After-commit effects are best effort and logged. Nested units, a second garage lock, and `db.transaction` inside a unit all throw `UnitOfWorkError`. |
| Garage and platform locks | same file | `pg_advisory_xact_lock(<space>, hashtext(key))`, the two-key form, whose key space doesn't overlap the existing single-key `hashtext` locks (Postgres docs). A per-process queue per key comes first, so units waiting on one garage don't each hold a pooled connection (`DB_POOL_MAX` is 10). Queue and database waits share one timeout (10 s default) that ends in `BusyError`, a "try again" message. Waits of 250 ms or more are logged as `uow.lock_wait`. |
| Nesting check | `server/db/index.ts` | The app's `db.transaction` throws inside a unit. It is the only change on a production path, and it never fires outside a unit. |
| Dialect | `server/db/dialect.ts` | `now`, `instant`, `istDate`, `qty`, `containsText`, `greatest`, `jsonArrayAgg`, `jsonObject`. The same 7 cases pass on Postgres (PGlite) and on local D1. |

**How shared helpers convert (decides phase 2):**
- `adjustStock`, `allocateNumber`, `notify` and `logActivity` each get a unit version beside the
  current `tx` version, for example `adjustStockInUnit(u, …)`.
- Then each feature's actions convert one at a time, calling only unit versions.
- A `tx` version is deleted when its last caller goes.
- A unit never joins an outer transaction. That would bring back immediate writes and break D1
  parity.

The integration test ports `adjustStock` and `nextSequenceValue` this way. The ports keep their
behaviour: no overselling, consecutive numbers, and a rolled-back unit gives its number back.

**What phase 1 has not shown:**
- **Concurrency on real Postgres.** PGlite runs whole transactions one after another: 20 of 20
  unlocked increments applied. So the 6 concurrency tests (serialising one garage, across two
  instances, the database lock timeout, garages not waiting on each other, the ported stock and
  numbering under load) detect that and skip there. They have not run anywhere yet. CI runs them on
  Postgres, but its last 5 runs (to 10 Dec) failed before any job ran a step, which fits the
  GitHub Actions billing block. Run them on real Postgres before phase 2
  converts the first feature.
- **Lock waits in production.** There are no callers until phase 2.
- **How long a unit may run.** Nothing limits it yet. A unit stuck on a slow call inside its
  function holds the garage lock and a pooled connection, and other instances get `BusyError`
  every 10 s until it ends. Phase 2 adds a bound before the first conversion: a per-unit
  `statement_timeout` and `idle_in_transaction_session_timeout`, or a JS deadline. Units should
  also do no network calls; those belong in `afterCommit`.

**Found while building:** raw SQL arithmetic on a quantity means different things on each database.
On Postgres, `on_hand + 1500` adds 1500 units; on D1 it adds 1.5. Quantity literals in raw SQL go
through `dialect().qty()`.

## Appendix: every transaction

Generated by `node apps/api-carvolf-edge/scripts/classify-transactions.mjs` on 2026-12-10. Paths are
relative to `packages/core/src`. Re-run it rather than editing this table.

| Bucket | Where | Function | Reaches |
|---|---|---|---|
| A1 | `features/backup/actions.ts:55` | `backUpNow` |  |
| A1 | `features/backup/actions.ts:71` | `saveBackupSchedule` |  |
| A1 | `features/backup/actions.ts:105` | `disconnectGoogleDrive` |  |
| A1 | `features/backup/actions.ts:225` | `restorePhotosFromDrive` |  |
| A1 | `features/branches/actions.ts:161` | `createBranch` |  |
| A1 | `features/branches/actions.ts:194` | `saveBranchHours` |  |
| A1 | `features/branches/actions.ts:223` | `saveBranchFacilities` |  |
| A1 | `features/branches/actions.ts:306` | `deleteBay` |  |
| A1 | `features/customers/actions.ts:105` | `updateCustomer` |  |
| A1 | `features/customers/actions.ts:132` | `archiveCustomer` |  |
| A1 | `features/platform/garages/actions.ts:225` | `runSubscription` |  |
| A1 | `features/settings/actions.ts:139` | `deleteTaxRate` |  |
| A1 | `features/staff/role-actions.ts:48` | `createRole` |  |
| A1 | `features/staff/role-actions.ts:79` | `duplicateRole` |  |
| A1 | `features/staff/role-actions.ts:117` | `saveRole` |  |
| A1 | `features/staff/role-actions.ts:150` | `resetRoleToTemplate` |  |
| A1 | `features/vehicles/actions.ts:169` | `updateVehicle` |  |
| A1 | `features/vehicles/actions.ts:211` | `changeVehicleOwner` |  |
| A1 | `features/vehicles/actions.ts:240` | `setVehicleStatus` |  |
| A1 | `features/vehicles/actions.ts:278` | `archiveVehicle` |  |
| A2 | `features/staff/role-actions.ts:178` | `deleteRole` |  |
| B | `features/account/change-password-action.ts:38` | `changeTemporaryPassword` | via forgetTrustedDevices |
| B | `features/account/profile-actions.ts:58` | `updateMyProfile` | via actor |
| B | `features/account/profile-actions.ts:90` | `changeMyPassword` | via actor, forgetTrustedDevices |
| B | `features/account/profile-actions.ts:111` | `signOutOtherDevices` | via actor |
| B | `features/account/profile-actions.ts:136` | `uploadMyPhoto` | via actor |
| B | `features/account/profile-actions.ts:149` | `removeMyPhoto` | via actor |
| B | `features/attendance/actions.ts:333` | `applyLeave` | via overlappingLeave |
| B | `features/attendance/actions.ts:455` | `saveAttendanceSettings` | via getAttendanceSettings, newQrToken, writeSetting |
| B | `features/attendance/actions.ts:475` | `regenerateQrCode` | via getAttendanceSettings, writeSetting, newQrToken |
| B | `features/attendance/actions.ts:494` | `addHoliday` | via inGarage |
| B | `features/attendance/actions.ts:512` | `removeHoliday` | via inGarage |
| B | `features/branches/actions.ts:92` | `updateBranch` | via changedFields, maskBank, fileChangeRequest |
| B | `features/branches/actions.ts:266` | `saveBay` | via changedFields |
| B | `features/check-in/actions.ts:70` | `checkIn` | via findOpenJob |
| B | `features/garage-profile/actions.ts:71` | `updateGarageProfile` | via fileChangeRequest |
| B | `features/garage-profile/actions.ts:111` | `updateBrandColor` | via readBrandColor |
| B | `features/inventory/parts/actions.ts:201` | `updatePart` | via writeCompatibility, writeLocation |
| B | `features/job-sheets/actions.ts:129` | `createServiceOrder` | via findOpenJob |
| B | `features/platform/admins/actions.ts:345` | `resetAdminMfa` | via revokeAppSessions, logPlatformActivity |
| B | `features/platform/console-settings/actions.ts:34` | `save` | via readConsoleSetting, writeConsoleSetting, logPlatformActivity |
| B | `features/platform/console-settings/actions.ts:133` | `deleteConsoleRole` | via logPlatformActivity |
| B | `features/platform/garages/actions.ts:296` | `resendOwnerInvite` | via inviteIdentifier, hashInviteToken, logPlatformActivity |
| B | `features/platform/masters/delete-all-actions.ts:20` | `previewDeleteAll` | via previewDeleteAllIn |
| B | `features/platform/masters/inventory-actions.ts:22` | `saveInventoryItem` | via inventorySpec |
| B | `features/platform/owner-emails/actions.ts:153` | `sendOwnerEmail` | via logPlatformActivity, peopleLabel |
| B | `features/platform/owner-emails/service.ts:67` | `ownerResetLink` | via inviteIdentifier, hashInviteToken |
| B | `features/platform/support/actions.ts:101` | `exitGarageSupport` | via logPlatformActivity |
| B | `features/settings/actions.ts:60` | `updateCompany` | via diff, fileChangeRequest |
| B | `features/settings/actions.ts:108` | `saveTaxRate` | via diff |
| B | `features/settings/actions.ts:164` | `saveDocumentSettings` | via getDocumentSettings, writeSetting, diff |
| B | `features/settings/actions.ts:183` | `saveAlertSettings` | via getAlertSettings, writeSetting, diff |
| B | `features/settings/actions.ts:210` | `saveWorkflowSettings` | via getWorkflowSettings, writeSetting, diff |
| B | `features/settings/numbering-actions.ts:72` | `saveNumberingSeries` | via numberPrefixes, highestUsed, formatDocumentNumber |
| B | `features/settings/support-code-actions.ts:31` | `issueSupportCodeAction` | via issueSupportCode |
| B | `features/staff/actions.ts:184` | `updateStaff` | via adminCandidates, breaksLastAdmin, countsTowardStaffLimit |
| B | `features/staff/actions.ts:233` | `setStaffStatus` | via breaksLastAdmin, adminCandidates, countsTowardStaffLimit |
| B | `features/staff/actions.ts:283` | `deleteStaff` | via breaksLastAdmin, adminCandidates, revokeLostGarageAccess |
| B | `features/staff/actions.ts:370` | `issueLogin` | via inviteIdentifier, hashInviteToken |
| B | `features/staff/set-password-action.ts:40` | `setPasswordFromInvite` | via inviteIdentifier, hashInviteToken, activatePlatformInvite |
| B | `features/vehicles/actions.ts:123` | `createVehicle` | via newQrToken |
| B | `server/backup/photos.ts:126` | `restoreMissingPhotos` | via urlHash |
| B | `server/backup/restore.ts:166` | `restoreBackup` | via q, garageFilter, insertTable |
| C | `features/attendance/actions.ts:111` | `checkIn` | row lock; via dayRow, timeIST, writeDay |
| C | `features/attendance/actions.ts:143` | `checkOut` | row lock; via dayRow, timeIST, writeDay |
| C | `features/attendance/actions.ts:249` | `markAttendance` | row lock; via dayRow, writeDay |
| C | `features/attendance/actions.ts:284` | `clearAttendance` | row lock; via dayRow, inGarage |
| C | `features/attendance/actions.ts:366` | `decideLeave` | row lock; via lockLeave, attendancePerson, calendarFor |
| C | `features/attendance/actions.ts:424` | `cancelLeave` | row lock; via lockLeave, inGarage |
| C | `features/check-in/actions.ts:74` | `checkIn` | numbering; advisory lock; via checkInVehicle |
| C | `features/check-in/actions.ts:102` | `sendToInspection` | numbering; row lock; via startInspection |
| C | `features/check-in/actions.ts:114` | `sendToEstimate` | row lock; via lockJob, setJobStage |
| C | `features/check-in/actions.ts:134` | `returnJobWithoutRepair` | stock; numbering; row lock; via returnWithoutRepair |
| C | `features/customers/actions.ts:69` | `createCustomer` | numbering; via allocateNumber, toRow |
| C | `features/customers/customer-vehicle-actions.ts:92` | `createCustomerWithVehicle` | numbering; via allocateNumber, newQrToken, registrationKey |
| C | `features/delivery/actions.ts:56` | `toggleHandoverCheck` | row lock; via setChecklistItem |
| C | `features/delivery/actions.ts:69` | `setAllHandoverChecks` | row lock; via setChecklistItem |
| C | `features/delivery/actions.ts:87` | `issueGatePassAction` | numbering; row lock; via issueGatePass |
| C | `features/delivery/actions.ts:108` | `runVerify` | row lock; via verifyAtGate |
| C | `features/delivery/actions.ts:134` | `issueInvoiceFromDelivery` | numbering; row lock; via issueInvoice |
| C | `features/delivery/actions.ts:158` | `returnWithoutRepairFromDelivery` | stock; numbering; row lock; via returnWithoutRepairAtDelivery |
| C | `features/delivery/actions.ts:174` | `reopenFromDeliveryAction` | row lock; via reopenFromDelivery |
| C | `features/estimates/actions.ts:56` | `saveEstimate` | numbering; row lock; via updateEstimate, createEstimate |
| C | `features/estimates/actions.ts:74` | `markEstimateSent` | row lock; via sendEstimate |
| C | `features/estimates/actions.ts:87` | `approveCustomerEstimate` | stock; numbering; row lock; via approveEstimate |
| C | `features/estimates/actions.ts:106` | `rejectCustomerEstimate` | stock; numbering; row lock; via rejectEstimate |
| C | `features/garage-profile/image-actions.ts:33` | `swap` | row lock |
| C | `features/inspections/actions.ts:36` | `saveInspection` | row lock; via saveInspectionDraft |
| C | `features/inspections/actions.ts:49` | `finishInspection` | stock; numbering; row lock; via completeInspection |
| C | `features/inspections/actions.ts:72` | `markInspectionRwr` | stock; numbering; row lock; via returnWithoutRepair |
| C | `features/inventory/part-in/actions.ts:49` | `recordPartIn` | stock; row lock; via adjustStock, formatQty |
| C | `features/inventory/parts/actions.ts:151` | `createPart` | stock; advisory lock; row lock; via nextPartNumber, writeCompatibility, writeLocation |
| C | `features/inventory/parts/actions.ts:288` | `deletePart` | row lock; via deletePartsIn |
| C | `features/inventory/parts/actions.ts:338` | `deleteParts` | row lock; via deletePartsIn |
| C | `features/inventory/parts/actions.ts:366` | `adjustPartStock` | stock; row lock; via adjustStock, formatQty |
| C | `features/inventory/parts/import-actions.ts:152` | `importInventoryItems` | advisory lock; via copyMasterItems |
| C | `features/inventory/parts/import-actions.ts:170` | `importAllInventoryItems` | advisory lock; via copyMasterItems |
| C | `features/inventory/purchase-orders/actions.ts:69` | `savePurchaseOrder` | numbering; row lock; via updateDraftPurchaseOrder, toDraft, createPurchaseOrder |
| C | `features/inventory/purchase-orders/actions.ts:83` | `placeOrder` | row lock; via placePurchaseOrder |
| C | `features/inventory/purchase-orders/actions.ts:97` | `receiveItems` | stock; row lock; via receivePurchaseOrder |
| C | `features/inventory/purchase-orders/actions.ts:118` | `cancelOrder` | row lock; via cancelPurchaseOrder |
| C | `features/inventory/suppliers/actions.ts:94` | `createSupplier` | advisory lock; via assertUniqueName, toRow, clearOtherDefaults |
| C | `features/inventory/suppliers/actions.ts:126` | `updateSupplier` | advisory lock; row lock; via assertUniqueName, toRow, bankDetailsFrom |
| C | `features/inventory/suppliers/actions.ts:174` | `deleteSupplier` | row lock |
| C | `features/invoices/actions.ts:65` | `saveInvoice` | stock; numbering; row lock; via saveInvoiceDraft, issueDraftInvoice |
| C | `features/invoices/actions.ts:84` | `issueInvoiceAction` | stock; numbering; row lock; via issueDraftInvoice |
| C | `features/invoices/actions.ts:99` | `voidInvoiceAction` | stock; row lock; via voidAndRestock |
| C | `features/invoices/actions.ts:113` | `reissueInvoiceAction` | advisory lock; row lock; via reissueInvoice |
| C | `features/job-sheets/actions.ts:132` | `createServiceOrder` | stock; numbering; advisory lock; row lock; via checkInVehicle, formLines, resolveDiscount |
| C | `features/job-sheets/actions.ts:180` | `startWork` | row lock; via startWorkOrder |
| C | `features/job-sheets/actions.ts:185` | `updateTask` | row lock; via setTaskStatus |
| C | `features/job-sheets/actions.ts:189` | `pauseWork` | row lock; via pauseWorkOrder |
| C | `features/job-sheets/actions.ts:193` | `resumeWork` | row lock; via resumeWorkOrder |
| C | `features/job-sheets/actions.ts:205` | `markWorkComplete` | stock; advisory lock; row lock; via completeWork, qcOn |
| C | `features/job-sheets/actions.ts:227` | `forceCloseSheet` | stock; advisory lock; row lock; via forceCompleteWork, qcOn |
| C | `features/job-sheets/actions.ts:243` | `markCompletedWithoutQc` | advisory lock; row lock; via completeAwaitingQc, qcOn |
| C | `features/job-sheets/actions.ts:258` | `createPoForShortages` | numbering; row lock; via raisePurchaseOrderForShortages |
| C | `features/job-sheets/actions.ts:273` | `reopenSheet` | row lock; via reopenWorkOrder |
| C | `features/job-sheets/actions.ts:288` | `returnWithoutRepairFromSheet` | stock; numbering; row lock; via returnSheetWithoutRepair |
| C | `features/job-sheets/actions.ts:303` | `assignSheet` | row lock; via assignWorkOrder, indiaDateTime |
| C | `features/job-sheets/actions.ts:323` | `saveInstructions` | row lock; via updateInstructions |
| C | `features/job-sheets/actions.ts:340` | `addLine` | stock; numbering; row lock; via addSheetLine |
| C | `features/job-sheets/actions.ts:392` | `addRequestToSheet` | stock; numbering; row lock; via addRequestedService |
| C | `features/job-sheets/actions.ts:397` | `removeLine` | stock; numbering; row lock; via removeSheetLine |
| C | `features/job-sheets/actions.ts:408` | `addRecommendationToSheet` | row lock; via addRecommendation, indiaDateTime |
| C | `features/job-sheets/actions.ts:417` | `removeRecommendation` | row lock; via deleteRecommendation |
| C | `features/job-sheets/actions.ts:444` | `addInspectionPointToSheet` | row lock; via addInspectionPoint |
| C | `features/job-sheets/actions.ts:458` | `removeInspectionPoint` | row lock; via deleteInspectionPoint |
| C | `features/payments/actions.ts:27` | `recordPaymentAction` | row lock; via setPayLater |
| C | `features/payments/actions.ts:32` | `recordPaymentAction` | numbering; row lock; via balanceOf, allocateOldestFirst, recordPayment |
| C | `features/platform/admins/actions.ts:101` | `inviteAdmin` | row lock; via withRoleAreas, writeInviteToken, logPlatformActivity |
| C | `features/platform/admins/actions.ts:164` | `updateAdmin` | row lock; via withRoleAreas, lockedSuperAdminCount, adminDepartments |
| C | `features/platform/admins/actions.ts:242` | `setAdminStatus` | row lock; via lockedSuperAdminCount, adminChangeBlocked, revokeAppSessions |
| C | `features/platform/admins/actions.ts:296` | `resendAdminInvite` | row lock; via logPlatformActivity, writeInviteToken |
| C | `features/platform/approvals/actions.ts:44` | `approveChangeRequestAction` | row lock; via approveChangeRequest, attachDecisionFile |
| C | `features/platform/approvals/actions.ts:69` | `rejectChangeRequestAction` | row lock; via rejectChangeRequest, attachDecisionFile |
| C | `features/platform/branding/actions.ts:24` | `saveBranding` | row lock; via readBranding, logPlatformActivity |
| C | `features/platform/branding/assets-actions.ts:29` | `writeSlot` | row lock; via readBrandAssets, logPlatformActivity |
| C | `features/platform/console-settings/actions.ts:92` | `saveConsoleRole` | row lock; via logPlatformActivity |
| C | `features/platform/features/actions.ts:22` | `applyModuleStateAction` | row lock; via applyModuleState |
| C | `features/platform/garages/actions.ts:138` | `approveGarage` | row lock; via approvePendingGarage |
| C | `features/platform/garages/actions.ts:156` | `setGarageStatus` | row lock; via changeGarageStatus |
| C | `features/platform/garages/actions.ts:176` | `saveGarageDetails` | row lock; via updateGarageDetails |
| C | `features/platform/garages/actions.ts:204` | `archiveGarageAction` | row lock; via archiveGarage |
| C | `features/platform/garages/actions.ts:210` | `restoreGarageAction` | row lock; via restoreGarage |
| C | `features/platform/garages/actions.ts:218` | `eraseGarageAction` | row lock; via eraseGarage |
| C | `features/platform/garages/actions.ts:332` | `setOwnerTemporaryPasswordAction` | row lock; via setOwnerTemporaryPassword |
| C | `features/platform/garages/actions.ts:358` | `saveGarageMember` | row lock; via updateGarageMember |
| C | `features/platform/garages/actions.ts:368` | `saveGarageBranch` | row lock; via updateGarageBranch |
| C | `features/platform/masters/delete-all-actions.ts:40` | `deleteAllMaster` | advisory lock; via runDeleteAllIn, logPlatformActivity |
| C | `features/platform/masters/import-actions.ts:65` | `previewImport` | advisory lock; row lock; via runImportIn |
| C | `features/platform/masters/import-actions.ts:95` | `runImport` | advisory lock; row lock; via runImportIn, logPlatformActivity |
| C | `features/platform/masters/server.ts:120` | `saveMaster` | advisory lock; row lock; via saveMasterIn |
| C | `features/platform/masters/server.ts:167` | `deleteMaster` | row lock; via logPlatformActivity |
| C | `features/platform/masters/service-actions.ts:68` | `moveServiceCategory` | advisory lock; via lockMaster, logPlatformActivity |
| C | `features/platform/masters/service-actions.ts:146` | `moveService` | advisory lock; via lockMaster, logPlatformActivity |
| C | `features/platform/masters/service-actions.ts:190` | `setCategoryActive` | advisory lock; via lockMaster, syncGarageCopies, logPlatformActivity |
| C | `features/platform/masters/service-actions.ts:230` | `offerAllServicesOnPlan` | row lock; via logPlatformActivity, syncAllGarageCopies |
| C | `features/platform/masters/service-actions.ts:261` | `setPlanService` | row lock; via logPlatformActivity, syncAllGarageCopies |
| C | `features/platform/masters/service-actions.ts:328` | `setPlanServices` | row lock; via logPlatformActivity, plural, syncAllGarageCopies |
| C | `features/platform/masters/service-actions.ts:408` | `resetGarageOverrides` | row lock; via logPlatformActivity |
| C | `features/platform/owner-emails/signature-actions.ts:38` | `writeSignatures` | row lock; via parseSignatures, logPlatformActivity |
| C | `features/platform/plans/actions.ts:28` | `savePlanAction` | row lock; via updatePlan, createPlan, savePlanAddons |
| C | `features/platform/plans/actions.ts:45` | `savePlanAccessAction` | row lock; via savePlanModules |
| C | `features/platform/plans/actions.ts:59` | `saveAddonAction` | row lock; via saveAddon |
| C | `features/platform/plans/actions.ts:69` | `deleteAddonAction` | row lock; via deleteAddon |
| C | `features/platform/plans/actions.ts:80` | `deletePlanAction` | row lock; via deletePlan |
| C | `features/platform/provision.ts:350` | `createGarage` | numbering; advisory lock; via provisionGarage |
| C | `features/platform/support/actions.ts:50` | `openGarageAsSupport` | row lock; via redeemSupportCode, markSupportCodeGrant, logPlatformActivity |
| C | `features/platform/support/erase-actions.ts:44` | `eraseGarageRecord` | stock; row lock; via recordNumber, eraseServiceOrder, eraseEstimate |
| C | `features/qc/actions.ts:30` | `submitQc` | advisory lock; row lock; via submitQcCheck |
| C | `features/ratings/service.ts:98` | `saveRating` | row lock |
| C | `features/rwr/actions.ts:29` | `saveRwrFollowUp` | row lock; via updateFollowUp |
| C | `features/rwr/actions.ts:42` | `markRwrHandedBack` | row lock; via markHandedBack |
| C | `features/service-parts/actions.ts:27` | `saveServiceParts` | row lock; via fromMilli, toMilli |
| C | `features/staff/actions.ts:122` | `createStaff` | numbering; via countsTowardStaffLimit, staffHeadcount, atStaffLimit |
| C | `features/subscription/actions.ts:23` | `switchPlan` | row lock; via switchPlanFromGarage |
| C | `server/backup/create.ts:52` | `createBackup` | snapshot; via readGarageRows |
