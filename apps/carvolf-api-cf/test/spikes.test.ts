import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { createTestHarness } from "wrangler";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/*
 * Phase 0 spikes (ADR 0002 §7, results in §11). Each runs a spike Worker through wrangler's test
 * harness (the same bundler, aliases and workerd as `wrangler dev`) with a fresh local D1, and
 * records what holds and what breaks.
 */
const appDir = path.resolve(import.meta.dirname, "..");

function migrationStatements() {
  const dir = path.join(appDir, "migrations");
  return readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort()
    .flatMap((f) => readFileSync(path.join(dir, f), "utf8").split("--> statement-breakpoint"))
    .map((s) => s.trim())
    .filter(Boolean)
    .map((sql) => ({ sql }));
}

const scope = {
  garageId: "0193e0a0-0000-7000-8000-000000000001",
  branchId: "0193e0a0-0000-7000-8000-0000000000b1",
  partId: "0193e0a0-0000-7000-8000-0000000000a1",
};

describe("spike 1: core stock code on D1", () => {
  const server = createTestHarness({ root: appDir, workers: [{ configPath: "./wrangler.spike-stock.jsonc" }] });

  beforeAll(async () => {
    await server.listen();
    const setup = await server.fetch("/setup", {
      method: "POST",
      body: JSON.stringify([
        ...migrationStatements(),
        { sql: "insert into garage (id, code, name) values (?, 'G1', 'Shree Ganesh Motors')", params: [scope.garageId] },
        { sql: "insert into branch (id, garage_id, code, name) values (?, ?, 'B1', 'Main')", params: [scope.branchId, scope.garageId] },
        {
          sql: "insert into part (id, garage_id, part_number, name, selling_price, unit) values (?, ?, 'EO-5W30', 'Engine Oil 5W-30', 45000, 'litre')",
          params: [scope.partId, scope.garageId],
        },
      ]),
    });
    expect(setup.status).toBe(200);
  }, 120_000);

  afterAll(async () => {
    await server.close();
  });

  const run = async (mode: string) => {
    const res = await server.fetch(`/run?mode=${mode}`, { method: "POST", body: JSON.stringify(scope) });
    return (await res.json()) as { ok: boolean; message?: string; at?: string[]; added?: unknown; reserved?: unknown };
  };

  it("bundles and runs core in workerd, but breaks at the row lock when given the D1 db as tx", async () => {
    const r = await run("raw");
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/\.for is not a function/);
  });

  it("with row locks made no-ops, breaks next at Postgres-only now()", async () => {
    const r = await run("nolock");
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/updated_at" = now\(\)/);
  });

  it("with now() rewritten too, runs the stock ledger unchanged until notify() hits array_agg/json_agg", async () => {
    const r = (await run("dialect")) as { ok: boolean; message?: string };
    // adjustStock(+5.5) and reserveStock(2) succeed; the -3.5 adjustment crosses the reorder level
    // and notify()'s recipient query uses array_agg, json_agg, json_build_object and ::text[].
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/array_agg/);
    expect(r.message).toMatch(/json_build_object/);
  });
});

describe("spike 3: GarageWriter mutex under parallel load", () => {
  const server = createTestHarness({ root: appDir, workers: [{ configPath: "./wrangler.spike-writer.jsonc" }] });
  const N = 30;

  beforeAll(async () => {
    await server.listen();
    const res = await server.fetch("/setup", {
      method: "POST",
      body: JSON.stringify([
        ...migrationStatements(),
        // The guard table and trigger ADR 0002 §3.1 adds as a D1-only migration.
        { sql: "create table _guard (reason text not null)" },
        { sql: "create trigger _guard_abort before insert on _guard begin select raise(abort, 'guard_failed'); end" },
        { sql: "insert into garage (id, code, name) values (?, 'G1', 'Shree Ganesh Motors')", params: [scope.garageId] },
        { sql: "insert into branch (id, garage_id, code, name) values (?, ?, 'B1', 'Main')", params: [scope.branchId, scope.garageId] },
        { sql: "insert into part (id, garage_id, part_number, name, selling_price) values (?, ?, 'BP-F', 'Brake Pads (Front)', 120000)", params: [scope.partId, scope.garageId] },
        { sql: "insert into stock_level (garage_id, part_id, branch_id) values (?, ?, ?)", params: [scope.garageId, scope.partId, scope.branchId] },
      ]),
    });
    expect(res.status).toBe(200);
  }, 120_000);

  afterAll(async () => {
    await server.close();
  });

  async function burst(via: "direct" | "do", guard: boolean) {
    await server.fetch("/reset", { method: "POST" });
    const started = Date.now();
    const results = (await Promise.all(
      Array.from({ length: N }, () => server.fetch(`/inc?via=${via}&guard=${guard ? 1 : 0}`, { method: "POST" }).then((r) => r.json())),
    )) as { ok: boolean; error?: string }[];
    const { on_hand } = (await (await server.fetch("/level")).json()) as { on_hand: number };
    const out = {
      via,
      guard,
      applied: on_hand / 1000,
      committed: results.filter((r) => r.ok).length,
      aborted: results.filter((r) => !r.ok).length,
      errors: [...new Set(results.filter((r) => !r.ok).map((r) => r.error?.replace(/^D1_ERROR: /, "").slice(0, 40)))],
      ms: Date.now() - started,
    };
    console.log("spike 3:", JSON.stringify(out));
    return out;
  }

  it("without the DO or guards, parallel read-decide-write loses updates", async () => {
    const r = await burst("direct", false);
    expect(r.committed).toBe(N); // every request "succeeded"…
    expect(r.applied).toBeLessThan(N); // …but increments were silently lost
  });

  it("guards turn lost updates into aborted batches, with nothing lost silently", async () => {
    const r = await burst("direct", true);
    expect(r.applied).toBe(r.committed);
    expect(r.aborted).toBeGreaterThan(0);
    expect(r.errors).toHaveLength(1);
    expect(r.errors[0]).toMatch(/^guard_failed/);
  });

  it("through the GarageWriter DO, every unit commits and none are lost", async () => {
    const r = await burst("do", true);
    expect(r).toMatchObject({ applied: N, committed: N, aborted: 0 });
    const stats = (await (await server.fetch("/stats")).json()) as { units: number; maxWaitMs: number; p50WaitMs: number };
    console.log("spike 3 mutex waits:", JSON.stringify(stats));
    expect(stats.units).toBe(N);
  });
});
