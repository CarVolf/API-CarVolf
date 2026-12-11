import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { sql, type SQL } from "drizzle-orm";
import { log } from "../observability/logger";
import type { Db } from "./index";
import type { Tx } from "./types";

/*
 * Unit of work (docs/architecture/adr/0002-d1-port-plan.md §3.1): read, decide, stage, commit.
 *
 * A unit runs with its garage's lock held (or a platform key's), reads committed data through
 * `u.read`, and stages writes and guards. Nothing staged runs until the function returns; then the
 * steps run in order in one transaction, and any failing guard rolls everything back. Effects that
 * must not run on rollback (email, cache tags) go to `u.afterCommit`.
 *
 * The same contract runs on D1 (a Durable Object per garage plus one `batch()`), so staged writes
 * are deferred on Postgres too: a unit that reads its own staged write, or awaits one, fails here,
 * where the integration tests run, instead of misbehaving on D1. Commit ignores staged writes'
 * results (D1 can't see them inside a batch either): ids are app-generated, so callers already
 * know what they insert.
 *
 * Lock order: a unit takes at most one platform lock and then at most one garage lock
 * (`u.forGarage`), never the other way round and never two garages. Nested units, and
 * `db.transaction` inside a unit, throw: a second connection could block on a lock this unit
 * holds while the unit waits on it in JS, which Postgres can't detect as a deadlock.
 *
 * Mixing with code not yet converted (phase 2) is safe: old code takes row and `hashtext` advisory
 * locks but never the garage lock, and the garage lock uses the two-key advisory form, whose key
 * space doesn't overlap the single-key one (Postgres docs, "Advisory Lock Functions").
 */

/** First key of the two-int4 advisory lock. Arbitrary, fixed, never reused for anything else. */
const LOCK_SPACE = { garage: 0x4356_0001, platform: 0x4356_0002 } as const;

const DEFAULT_LOCK_TIMEOUT_MS = 10_000;
/** Lock waits at or above this are logged as warnings (ADR 0002 §8 monitoring). */
const SLOW_LOCK_WAIT_MS = 250;

/** A unit was used in a way the D1 port can't support. Always a programming error. */
export class UnitOfWorkError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UnitOfWorkError";
  }
}

/** The garage (or platform key) stayed locked by other work past the lock timeout. */
export class BusyError extends Error {
  constructor(message = "Someone else is saving changes for this garage. Try again in a moment.") {
    super(message);
    this.name = "BusyError";
  }
}

/** Reads see committed data only; nothing staged in this unit is visible. */
export type UnitRead = Pick<Tx, "select" | "selectDistinct" | "query" | "$count">;

/** Builders for staged writes. Awaiting one throws: pass it to `u.stage()`. */
export type UnitWrite = Pick<Tx, "insert" | "update" | "delete">;

/** A staged write: any insert, update or delete built from `u.write`, not awaited. */
export type StagedWrite = PromiseLike<unknown>;

export interface UnitOfWork {
  readonly read: UnitRead;
  readonly write: UnitWrite;
  /** Queue writes; they run at commit, in the order staged, interleaved with guards. */
  stage(...writes: StagedWrite[]): void;
  /**
   * At commit, at this point in the step order, `holds` must be true or the whole unit rolls back
   * with `error()`. `holds` is one self-contained boolean SQL expression, usually `exists (...)`.
   * Use it to re-check a value read earlier (`on_hand = :seen`) before the write that changes it.
   */
  guard(holds: SQL, error: () => Error): void;
  /** Runs after a successful commit, best effort: a failure is logged, never thrown. */
  afterCommit(effect: () => Promise<void> | void): void;
}

export interface PlatformUnitOfWork extends UnitOfWork {
  /** Also take one garage's lock, inside this platform unit (platform first, then garage). */
  forGarage(garageId: string): Promise<void>;
}

export type UnitOptions = {
  /** Shown in lock-wait logs, e.g. "inventory.adjustPartStock". No personal data. */
  label?: string;
  lockTimeoutMs?: number;
};

type Step = { kind: "write"; query: PromiseLike<unknown> } | { kind: "guard"; holds: SQL; error: () => Error };
type Scope = { kind: "garage" | "platform"; key: string };

const active = new AsyncLocalStorage<Scope>();

/** Throws inside a unit of work. `db.transaction` calls this (server/db/index.ts). */
export function assertNotInUnit(what: string) {
  const scope = active.getStore();
  if (scope) {
    throw new UnitOfWorkError(
      `${what} inside a ${scope.kind} unit of work. Use the unit's own read, write and stage instead (ADR 0002 §3.1).`,
    );
  }
}

/**
 * Wraps a write builder so that awaiting it (directly or at any point in its chain) throws, while
 * `stage()` can still find and run the real builder.
 */
const realQuery = new WeakMap<object, PromiseLike<unknown>>();
function poison<T extends object>(target: T): T {
  const proxy: T = new Proxy(target, {
    get(t, prop) {
      if (prop === "then") {
        return () => {
          throw new UnitOfWorkError("A staged write was awaited. Pass it to u.stage(); it runs at commit.");
        };
      }
      const value = Reflect.get(t, prop, t);
      if (typeof value !== "function") return value;
      return (...args: unknown[]) => {
        const result = value.apply(t, args);
        if (result === t) return proxy;
        return result !== null && typeof result === "object" ? poison(result) : result;
      };
    },
  });
  realQuery.set(proxy, target as unknown as PromiseLike<unknown>);
  return proxy;
}

/**
 * `u.read` at run time, not only in its type: select, selectDistinct, query and $count work,
 * anything else throws. So a helper not converted yet, handed u.read as a tx, can't write
 * immediately on Postgres and pass tests that D1 would fail.
 */
const READ_METHODS = new Set<PropertyKey>(["select", "selectDistinct", "query", "$count"]);
function readOnly(tx: Tx): UnitRead {
  return new Proxy(tx, {
    get(t, prop) {
      if (READ_METHODS.has(prop)) {
        const value = Reflect.get(t, prop, t);
        return typeof value === "function" ? value.bind(t) : value;
      }
      if (typeof prop === "symbol" || prop === "then") return undefined;
      throw new UnitOfWorkError(`u.read.${String(prop)} is not allowed: u.read only reads. Stage writes with u.write and u.stage().`);
    },
  }) as unknown as UnitRead;
}

/**
 * Per-process queue per lock key, so units waiting on one garage don't each hold a pooled
 * connection (DB_POOL_MAX is 10). Waiting here counts against the same lock timeout.
 */
function createQueue() {
  const tails = new Map<string, Promise<unknown>>();
  return async function queued<T>(key: string, timeoutMs: number, fn: () => Promise<T>): Promise<T> {
    const previous = tails.get(key) ?? Promise.resolve();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const turn = Promise.race([
      previous.then(
        () => "ready" as const,
        () => "ready" as const,
      ),
      new Promise<"timeout">((resolve) => {
        timer = setTimeout(() => resolve("timeout"), timeoutMs);
      }),
    ]);
    // The next unit waits for this one whether it runs, fails or times out in the queue.
    const run = turn.then((t) => {
      clearTimeout(timer);
      if (t === "timeout") throw new BusyError();
      return fn();
    });
    const tail = run.then(
      () => undefined,
      () => undefined,
    );
    // A unit that timed out in the queue must not let the next one jump ahead of the running one.
    const chained = Promise.all([previous.catch(() => undefined), tail]);
    tails.set(key, chained);
    try {
      return await run;
    } finally {
      if (tails.get(key) === chained) tails.delete(key);
    }
  };
}

async function lock(tx: Tx, space: number, key: string, timeoutMs: number) {
  // set_config(..., true) is SET LOCAL: lock_timeout applies to this transaction only, and is
  // restored right after the lock is held so old-style row locks keep their usual behaviour.
  const [{ previous }] = (await tx.execute(sql`select current_setting('lock_timeout') as previous`)).rows as { previous: string }[];
  await tx.execute(sql`select set_config('lock_timeout', ${`${timeoutMs}ms`}, true)`);
  try {
    await tx.execute(sql`select pg_advisory_xact_lock(${space}::int4, hashtext(${key}))`);
  } catch (err) {
    if ((err as { code?: string }).code === "55P03" || (err as { cause?: { code?: string } }).cause?.code === "55P03") throw new BusyError();
    throw err;
  }
  await tx.execute(sql`select set_config('lock_timeout', ${previous}, true)`);
}

function hold(value: unknown): value is true {
  return value === true || value === "t" || value === 1;
}

/** Unit-of-work runners on a Postgres database. The app's own are exported below. */
export function createUnitRunner(database: Db) {
  const queued = createQueue();
  async function runUnit<T>(scope: Scope, opts: UnitOptions, fn: (u: PlatformUnitOfWork) => Promise<T>): Promise<T> {
    if (active.getStore()) {
      throw new UnitOfWorkError(`A ${scope.kind} unit of work was started inside another unit. Nest garage work with u.forGarage() inside a platform unit only.`);
    }
    const timeoutMs = opts.lockTimeoutMs ?? DEFAULT_LOCK_TIMEOUT_MS;
    const effects: (() => Promise<void> | void)[] = [];
    const waits: { kind: Scope["kind"]; waitMs: number }[] = [];

    const result = await queued(`${scope.kind}:${scope.key}`, timeoutMs, () =>
      database.transaction(async (tx) => {
        const timed = async (kind: Scope["kind"], key: string) => {
          const started = performance.now();
          await lock(tx, LOCK_SPACE[kind], key, timeoutMs);
          waits.push({ kind, waitMs: Math.round(performance.now() - started) });
        };
        await timed(scope.kind, scope.key);

        const steps: Step[] = [];
        let garageTaken: string | null = scope.kind === "garage" ? scope.key : null;
        let committing = false;
        const unit: PlatformUnitOfWork = {
          read: readOnly(tx),
          write: poison({ insert: tx.insert.bind(tx), update: tx.update.bind(tx), delete: tx.delete.bind(tx) }) as UnitWrite,
          stage(...writes) {
            if (committing) throw new UnitOfWorkError("stage() after the unit returned.");
            for (const w of writes) {
              const query = realQuery.get(w as object);
              if (!query) throw new UnitOfWorkError("stage() takes writes built from u.write only.");
              steps.push({ kind: "write", query });
            }
          },
          guard(holds, error) {
            if (committing) throw new UnitOfWorkError("guard() after the unit returned.");
            steps.push({ kind: "guard", holds, error });
          },
          afterCommit(effect) {
            effects.push(effect);
          },
          async forGarage(garageId) {
            if (scope.kind !== "platform") throw new UnitOfWorkError("forGarage() is for platform units; this unit already holds its garage.");
            if (garageTaken === garageId) return;
            if (garageTaken) throw new UnitOfWorkError("A unit holds at most one garage lock. Run one unit per garage.");
            await timed("garage", garageId);
            garageTaken = garageId;
          },
        };

        const value = await active.run(scope, () => fn(unit));
        committing = true;
        for (const step of steps) {
          if (step.kind === "write") {
            await step.query;
          } else {
            const [row] = (await tx.execute(sql`select (${step.holds}) as holds`)).rows as { holds: unknown }[];
            if (!hold(row?.holds)) throw step.error();
          }
        }
        return value;
      }),
    );

    for (const w of waits) {
      const fields = { kind: w.kind, label: opts.label ?? "unlabelled", waitMs: w.waitMs };
      if (w.waitMs >= SLOW_LOCK_WAIT_MS) log.warn("uow.lock_wait", fields);
      else log.debug("uow.lock_wait", fields);
    }
    for (const effect of effects) {
      try {
        await effect();
      } catch (err) {
        log.error("uow.after_commit_failed", { label: opts.label ?? "unlabelled", error: err });
      }
    }
    return result;
  }

  return {
    /** Run one unit of work with `garageId`'s lock held. */
    runForGarage<T>(garageId: string, fn: (u: UnitOfWork) => Promise<T>, opts: UnitOptions = {}): Promise<T> {
      return runUnit({ kind: "garage", key: garageId }, opts, fn);
    },
    /** Run one unit of work with a platform lock held (`garage_code`, `master:<key>`, `plan:<id>` …). */
    runForPlatform<T>(key: string, fn: (u: PlatformUnitOfWork) => Promise<T>, opts: UnitOptions = {}): Promise<T> {
      return runUnit({ kind: "platform", key }, opts, fn);
    },
  };
}
