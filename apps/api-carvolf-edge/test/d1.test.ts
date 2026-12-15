import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { and, eq, inArray, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { getPlatformProxy } from "wrangler";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "../src/db/schema";
import { quantityCodec } from "../src/db/pg-shim";
import { sqliteDialect } from "@bms-carvolf/core/server/db/dialect";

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

/*
 * D1 side of the dialect parity test (ADR 0002 §5). The same cases run on Postgres in
 * apps/garage/tests/integration/dialect.test.ts; keep the two in step.
 */
describe("dialect: sqlite on local D1", () => {
  const d = sqliteDialect;
  const ids = [garageId, "0193e0a0-0000-7000-8000-000000000002"];
  const one = async <T>(expr: ReturnType<typeof sql<T>>) => {
    const [row] = await db.select({ v: expr }).from(schema.garage).where(eq(schema.garage.id, garageId));
    return row!.v;
  };

  beforeAll(async () => {
    await db.insert(schema.garage).values({ id: ids[1]!, code: "G2", name: "Flat 50% Off Tyres" });
  });

  it("now() is the current instant", async () => {
    const v = await one(d.now());
    expect(Math.abs(new Date(v as number).getTime() - Date.now())).toBeLessThan(60_000);
  });

  it("istDate() turns the day at IST midnight, not UTC", async () => {
    expect(await one(d.istDate(d.instant(new Date("2026-12-10T18:00:00Z"))))).toBe("2026-12-10");
    expect(await one(d.istDate(d.instant(new Date("2026-12-10T18:45:00Z"))))).toBe("2026-12-11");
  });

  it("containsText() ignores case and treats % and _ literally", async () => {
    const match = async (text: string) =>
      (await db.select({ id: schema.garage.id }).from(schema.garage).where(and(inArray(schema.garage.id, ids), d.containsText(schema.garage.name, text)))).length;
    expect(await match("ganesh")).toBe(1);
    expect(await match("50%")).toBe(1);
    expect(await match("Shree_Ganesh")).toBe(0);
  });

  it("greatest() picks the larger value", async () => {
    expect(Number(await one(d.greatest(3, 7)))).toBe(7);
  });

  it("jsonArrayAgg() returns a JS array, and [] for no rows", async () => {
    const [all] = await db.select({ v: d.jsonArrayAgg<string>(schema.garage.name) }).from(schema.garage).where(inArray(schema.garage.id, ids));
    expect([...all!.v].sort()).toEqual(["Flat 50% Off Tyres", "Shree Ganesh Motors"]);
    const [none] = await db.select({ v: d.jsonArrayAgg<string>(schema.garage.name) }).from(schema.garage).where(eq(schema.garage.code, "NO-SUCH-GARAGE"));
    expect(none!.v).toEqual([]);
  });

  it("jsonObject() returns a JS object", async () => {
    expect(await one(d.jsonObject({ name: schema.garage.name, n: sql`1` }))).toEqual({ name: "Shree Ganesh Motors", n: 1 });
  });

  it("qty() adds a quantity in raw SQL in the column's own units", async () => {
    const where = and(eq(schema.stockLevel.partId, "p1"), eq(schema.stockLevel.branchId, "b1"));
    const [before] = await db.select({ onHand: schema.stockLevel.onHand }).from(schema.stockLevel).where(where);
    await db.update(schema.stockLevel).set({ onHand: sql`${schema.stockLevel.onHand} + ${d.qty("1.5")}` }).where(where);
    const [row] = await db.select({ onHand: schema.stockLevel.onHand }).from(schema.stockLevel).where(where);
    expect(quantityCodec.toMilli(row!.onHand) - quantityCodec.toMilli(before!.onHand)).toBe(1500);
  });
});
