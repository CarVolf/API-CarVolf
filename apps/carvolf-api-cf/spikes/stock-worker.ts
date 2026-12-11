/*
 * Phase 0, spike 1 (ADR 0002 §7): run core's real stock code (packages/core/src/server/inventory/stock.ts)
 * in workerd against D1, with @bms-carvolf/database/schema aliased to the generated D1 schema.
 * Not part of the API: wrangler.spike-stock.jsonc bundles it, and test/spikes.test.ts runs it in Miniflare.
 *
 * POST /setup          body: SQL statements to run in one batch (migrations, seed rows)
 * POST /run?mode=raw    pass the D1 drizzle db straight in as core's `tx`
 * POST /run?mode=nolock the same, with .for("update") made a no-op (what a garage-serialised
 *                       unit of work would make unnecessary)
 * POST /run?mode=dialect nolock, plus now() rewritten in the SQL text at the driver (a stand-in
 *                       for the dialect module of ADR 0002 §5), to find what breaks after that
 */
import { drizzle } from "drizzle-orm/d1";
import { SQLiteSelectBase } from "drizzle-orm/sqlite-core";
import { adjustStock, reserveStock } from "@bms-carvolf/core/server/inventory/stock";
import * as schema from "../src/db/schema";

type Env = { DB: D1Database };

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    if (new URL(req.url).pathname === "/setup") {
      const stmts = (await req.json()) as { sql: string; params?: unknown[] }[];
      await env.DB.batch(stmts.map((s) => env.DB.prepare(s.sql).bind(...(s.params ?? []))));
      return Response.json({ ok: true, statements: stmts.length });
    }
    const mode = new URL(req.url).searchParams.get("mode");
    const scope = (await req.json()) as { garageId: string; branchId: string; partId: string };
    if (mode === "nolock" || mode === "dialect") {
      (SQLiteSelectBase.prototype as unknown as { for: () => unknown }).for = function (this: unknown) {
        return this;
      };
    }
    const d1 =
      mode === "dialect"
        ? (new Proxy(env.DB, {
            get(target, prop) {
              if (prop === "prepare") return (q: string) => target.prepare(q.replaceAll("now()", "(cast(unixepoch('subsec') * 1000 as integer))"));
              const v = Reflect.get(target, prop);
              return typeof v === "function" ? v.bind(target) : v;
            },
          }) as D1Database)
        : env.DB;
    const db = drizzle(d1, { schema, casing: "snake_case" });
    const tx = db as unknown as Parameters<typeof adjustStock>[0];
    try {
      const added = await adjustStock(tx, scope, { quantity: "5.5", reason: "opening" });
      const reserved = await reserveStock(tx, scope, "2");
      // Takes available from 3.5 to 0: crosses the reorder level, so notify() runs its recipient query.
      const damaged = await adjustStock(tx, scope, { quantity: "-3.5", reason: "damaged" });
      const movements = await env.DB.prepare("select quantity, reason from stock_movement order by created_at, rowid").all();
      const notifications = await env.DB.prepare("select event, severity, title from notification").all();
      return Response.json({ ok: true, added, reserved, damaged, movements: movements.results, notifications: notifications.results });
    } catch (err) {
      const e = err as Error;
      return Response.json({ ok: false, name: e.name, message: e.message, at: e.stack?.split("\n").slice(1, 4).map((l) => l.trim()) });
    }
  },
};
