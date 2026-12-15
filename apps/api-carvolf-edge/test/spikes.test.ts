import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { hashPassword } from "better-auth/crypto";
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
    const r = (await run("dialect")) as { ok: boolean; message?: string; [k: string]: unknown };
    // adjustStock(+5.5) and reserveStock(2) succeed; the -3.5 adjustment crosses the reorder level
    // and notify()'s recipient query uses array_agg, json_agg, json_build_object and ::text[].
    expect(r.ok).toBe(false);
    expect(r).toMatchObject({
      added: { onHand: "5.5", reserved: "0", available: "5.5" },
      reserved: { onHand: "5.5", reserved: "2", available: "3.5", heldNow: "2", short: "0" },
      stored: { on_hand: 5500, reserved: 2000 },
    });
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

describe("spike 2: Better Auth on D1", () => {
  const server = createTestHarness({ root: appDir, workers: [{ configPath: "./wrangler.spike-auth.jsonc" }] });
  const person = { email: "ravi.kulkarni@example.in", password: "Brake-pads-2027", name: "Ravi Kulkarni" };
  const post = (p: string, body: unknown, headers: Record<string, string> = {}) =>
    server.fetch(p, { method: "POST", headers: { "content-type": "application/json", origin: "http://localhost", "cf-connecting-ip": "203.0.113.7", ...headers }, body: JSON.stringify(body) });
  let token = "";

  beforeAll(async () => {
    await server.listen();
    const res = await server.fetch("/setup", { method: "POST", body: JSON.stringify(migrationStatements()) });
    expect(res.status).toBe(200);
  }, 120_000);

  afterAll(async () => {
    await server.close();
  });

  it("signs up and signs in with email and password, and hands out a signed bearer token", async () => {
    let t = Date.now();
    const up = await post("/api/auth/sign-up/email", { ...person, phone: "+91 98220 41234" });
    const signUpMs = Date.now() - t;
    expect(up.status, await up.clone().text()).toBe(200);
    t = Date.now();
    const signIn = await post("/api/auth/sign-in/email", { email: person.email, password: person.password });
    const signInMs = Date.now() - t;
    expect(signIn.status, await signIn.clone().text()).toBe(200);
    token = signIn.headers.get("set-auth-token") ?? "";
    expect(token).toMatch(/\./); // signed: "<token>.<signature>"
    console.log("spike 2 timings:", JSON.stringify({ signUpMs, signInMs }));
  });

  it("reads the session from the bearer token, with the app field and phone", async () => {
    const res = await server.fetch("/api/auth/get-session", { headers: { authorization: `Bearer ${token}` } });
    const body = (await res.json()) as { session: { app: string }; user: { email: string; phone: string } } | null;
    expect(body?.user).toMatchObject({ email: person.email, phone: "+91 98220 41234" });
    expect(body?.session.app).toBe("garage");
  });

  it("rejects an unsigned bearer token", async () => {
    const res = await server.fetch("/api/auth/get-session", { headers: { authorization: `Bearer ${token.split(".")[0]}` } });
    expect(await res.json()).toBeNull();
  });

  it("rate-limits sign-in in the database table", async () => {
    const statuses = [];
    for (let i = 0; i < 6; i++) statuses.push((await post("/api/auth/sign-in/email", { email: person.email, password: "wrong-password" }, { "cf-connecting-ip": "198.51.100.9" })).status);
    expect(statuses.slice(0, 5).every((s) => s === 401)).toBe(true);
    expect(statuses[5]).toBe(429);
  });

  it("signs in a user whose password hash was made in Node, as migrated production rows would be", async () => {
    const userId = "0193e0a0-0000-7000-8000-0000000000c1";
    const hash = await hashPassword("Clutch-plate-2027");
    const now = Date.now();
    const setup = await server.fetch("/setup", {
      method: "POST",
      body: JSON.stringify([
        { sql: "insert into user (id, name, email, email_verified, created_at, updated_at) values (?, 'Anita Deshpande', 'anita.deshpande@example.in', 1, ?, ?)", params: [userId, now, now] },
        { sql: "insert into account (id, account_id, provider_id, user_id, password, created_at, updated_at) values (?, ?, 'credential', ?, ?, ?, ?)", params: ["0193e0a0-0000-7000-8000-0000000000c2", userId, userId, hash, now, now] },
      ]),
    });
    expect(setup.status).toBe(200);
    const signIn = await post("/api/auth/sign-in/email", { email: "anita.deshpande@example.in", password: "Clutch-plate-2027" }, { "cf-connecting-ip": "192.0.2.44" });
    expect(signIn.status, await signIn.clone().text()).toBe(200);
  });

  it("signs out and the token stops working", async () => {
    const out = await post("/api/auth/sign-out", {}, { authorization: `Bearer ${token}` });
    expect(out.status).toBe(200);
    const res = await server.fetch("/api/auth/get-session", { headers: { authorization: `Bearer ${token}` } });
    expect(await res.json()).toBeNull();
  });
});
