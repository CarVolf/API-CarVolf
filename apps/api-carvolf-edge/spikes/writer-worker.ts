/*
 * Phase 0, spike 3 (ADR 0002 §3.2): does a per-garage Durable Object with an in-memory mutex
 * serialise read-decide-write units of work against D1, and do guards catch writers that bypass it?
 * Not part of the API: wrangler.spike-writer.jsonc runs it, test/spikes.test.ts drives it.
 *
 * POST /setup                     SQL statements to run in one batch
 * POST /reset                     on_hand = 0
 * POST /inc?via=direct|do&guard=0|1  one read → wait → write increment of 1 (1000 thousandths)
 * GET  /level                     current on_hand (thousandths)
 */
import { DurableObject } from "cloudflare:workers";

type Env = { DB: D1Database; GARAGE_WRITER: DurableObjectNamespace<GarageWriter> };
type Key = { garageId: string; partId: string; branchId: string };

const WHERE = "garage_id = ? and part_id = ? and branch_id = ?";

/** One unit of work: read, decide in JS (with a gap that invites interleaving), commit one batch. */
async function increment(db: D1Database, k: Key, guard: boolean): Promise<{ ok: boolean; error?: string }> {
  const row = await db.prepare(`select on_hand from stock_level where ${WHERE}`).bind(k.garageId, k.partId, k.branchId).first<{ on_hand: number }>();
  const seen = row!.on_hand;
  await scheduler.wait(5);
  const stmts = [];
  if (guard) {
    // Aborts the whole batch when the row moved since it was read (ADR 0002 §3.1 guard).
    stmts.push(
      db
        .prepare(`insert into _guard (reason) select 'stock_changed' where not exists (select 1 from stock_level where ${WHERE} and on_hand = ?)`)
        .bind(k.garageId, k.partId, k.branchId, seen),
    );
  }
  stmts.push(db.prepare(`update stock_level set on_hand = ? where ${WHERE}`).bind(seen + 1000, k.garageId, k.partId, k.branchId));
  try {
    await db.batch(stmts);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }
}

export class GarageWriter extends DurableObject<Env> {
  #tail: Promise<unknown> = Promise.resolve();
  #waits: number[] = [];

  /** Explicit mutex: DO input gates don't cover awaits on D1, so they don't serialise this. */
  #lock<T>(fn: () => Promise<T>): Promise<T> {
    const queued = Date.now();
    const run = this.#tail.then(() => {
      this.#waits.push(Date.now() - queued);
      return fn();
    });
    this.#tail = run.catch(() => undefined);
    return run;
  }

  increment(k: Key, guard: boolean) {
    return this.#lock(() => increment(this.env.DB, k, guard));
  }

  stats() {
    const w = [...this.#waits].sort((a, b) => a - b);
    this.#waits = [];
    return { units: w.length, maxWaitMs: w.at(-1) ?? 0, p50WaitMs: w[Math.floor(w.length / 2)] ?? 0 };
  }
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const key: Key = { garageId: "0193e0a0-0000-7000-8000-000000000001", partId: "0193e0a0-0000-7000-8000-0000000000a1", branchId: "0193e0a0-0000-7000-8000-0000000000b1" };
    switch (url.pathname) {
      case "/setup": {
        const stmts = (await req.json()) as { sql: string; params?: unknown[] }[];
        await env.DB.batch(stmts.map((s) => env.DB.prepare(s.sql).bind(...(s.params ?? []))));
        return Response.json({ ok: true });
      }
      case "/reset":
        await env.DB.prepare(`update stock_level set on_hand = 0 where ${WHERE}`).bind(key.garageId, key.partId, key.branchId).run();
        return Response.json({ ok: true });
      case "/level": {
        const row = await env.DB.prepare(`select on_hand from stock_level where ${WHERE}`).bind(key.garageId, key.partId, key.branchId).first();
        return Response.json(row);
      }
      case "/stats":
        return Response.json(await env.GARAGE_WRITER.getByName(key.garageId).stats());
      case "/inc": {
        const guard = url.searchParams.get("guard") === "1";
        const r = url.searchParams.get("via") === "do" ? await env.GARAGE_WRITER.getByName(key.garageId).increment(key, guard) : await increment(env.DB, key, guard);
        return Response.json(r);
      }
    }
    return new Response("not found", { status: 404 });
  },
};
