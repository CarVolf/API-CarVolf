import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { and, eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { getPlatformProxy } from "wrangler";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "../src/db/schema";

/*
 * Runs against Miniflare's D1 (the same engine wrangler dev uses) through drizzle-orm/d1, so the
 * column codecs are exercised the way the Worker will use them, and so is the raw-SQL gap
 * (ADR 0002 §5: sql<T> selects skip the codecs unless mapped with .mapWith(column)).
 */
const appDir = path.resolve(import.meta.dirname, "..");
let proxy: Awaited<ReturnType<typeof getPlatformProxy<{ DB: D1Database }>>>;
let db: ReturnType<typeof drizzle<typeof schema>>;
const garageId = "0193e0a0-0000-7000-8000-000000000001";

beforeAll(async () => {
  proxy = await getPlatformProxy<{ DB: D1Database }>({ configPath: path.join(appDir, "wrangler.jsonc"), persist: false });
  const d1 = proxy.env.DB;
  const dir = path.join(appDir, "migrations");
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    const stmts = readFileSync(path.join(dir, f), "utf8").split("--> statement-breakpoint").map((s) => s.trim()).filter(Boolean);
    await d1.batch(stmts.map((s) => d1.prepare(s)));
  }
  db = drizzle(d1, { schema, casing: "snake_case" });
  await db.insert(schema.garage).values({ id: garageId, code: "G1", name: "Shree Ganesh Motors" });
  await db.insert(schema.branch).values({ id: "b1", garageId, code: "B1", name: "Main" });
  await db.insert(schema.part).values({ id: "p1", garageId, name: "Engine Oil 5W-30", partNumber: "EO-5W30", sellingPrice: 45000, unit: "litre" });
}, 60_000);

afterAll(async () => {
  await proxy?.dispose();
});

describe("drizzle on local D1", () => {
  it("round-trips quantities as decimal strings stored in thousandths", async () => {
    await db.insert(schema.stockLevel).values({ garageId, partId: "p1", branchId: "b1", onHand: "3.5", reserved: "1.25" });
    const where = and(eq(schema.stockLevel.partId, "p1"), eq(schema.stockLevel.branchId, "b1"));
    const [row] = await db.select({ onHand: schema.stockLevel.onHand, reserved: schema.stockLevel.reserved }).from(schema.stockLevel).where(where);
    expect(row).toEqual({ onHand: "3.5", reserved: "1.25" });
    const [stored] = await db.select({ raw: sql<number>`${schema.stockLevel.onHand}` }).from(schema.stockLevel).where(where);
    expect(stored!.raw).toBe(3500);
  });

  it("returns raw driver values from sql<T> unless mapped with the column", async () => {
    const where = and(eq(schema.stockLevel.partId, "p1"), eq(schema.stockLevel.branchId, "b1"));
    const available = sql`${schema.stockLevel.onHand} - ${schema.stockLevel.reserved}`;
    const [raw] = await db.select({ v: sql<string>`${available}` }).from(schema.stockLevel).where(where);
    expect(raw!.v).toBe(2250); // typed string, really thousandths: the gap ADR 0002 §5 closes
    const [mapped] = await db.select({ v: sql<string>`${available}`.mapWith(schema.stockLevel.onHand) }).from(schema.stockLevel).where(where);
    expect(mapped!.v).toBe("2.25");
  });

  it("reads timestamps as Date and booleans as boolean", async () => {
    const [g] = await db.select({ createdAt: schema.garage.createdAt, requiresApproval: schema.garage.requiresApproval }).from(schema.garage);
    expect(g!.createdAt).toBeInstanceOf(Date);
    expect(Math.abs(g!.createdAt.getTime() - Date.now())).toBeLessThan(60_000);
    expect(g!.requiresApproval).toBe(true);
  });

  it("rolls back a whole batch when a CHECK fails", async () => {
    const where = and(eq(schema.stockLevel.partId, "p1"), eq(schema.stockLevel.branchId, "b1"));
    await expect(
      db.batch([
        db.update(schema.stockLevel).set({ onHand: "10" }).where(where),
        db.update(schema.stockLevel).set({ reserved: "-1" }).where(where),
      ]),
    ).rejects.toThrow(/CHECK/);
    const [row] = await db.select({ onHand: schema.stockLevel.onHand }).from(schema.stockLevel).where(where);
    expect(row!.onHand).toBe("3.5");
  });
});
