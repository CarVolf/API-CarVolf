import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { and, eq, inArray, sql } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "@bms-carvolf/database/schema";
import { postgresDialect as d } from "@bms-carvolf/core/server/db/dialect";
import { toMilli } from "@bms-carvolf/core/lib/quantity";

/*
 * Postgres side of the dialect parity test (ADR 0002 §5). The same cases run on D1 in
 * apps/api-carvolf-edge/test/d1.test.ts; keep the two in step.
 */
const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("dialect: postgres (integration)", () => {
  const pool = new Pool({ connectionString: url, max: 2 });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  const ids: string[] = [];
  let branchId = "";
  let partId = "";

  const one = async <T>(expr: ReturnType<typeof sql<T>>) => {
    const [row] = await db.select({ v: expr }).from(schema.garage).where(eq(schema.garage.id, ids[0]!));
    return row!.v;
  };

  beforeAll(async () => {
    const stamp = Date.now().toString().slice(-8);
    const rows = await db
      .insert(schema.garage)
      .values([
        { code: `DLA${stamp}`, name: "Shree Ganesh Motors" },
        { code: `DLB${stamp}`, name: "Flat 50% Off Tyres" },
      ])
      .returning({ id: schema.garage.id });
    ids.push(...rows.map((r) => r.id));
    const [b] = await db.insert(schema.branch).values({ garageId: ids[0]!, code: "T1", name: "Main" }).returning({ id: schema.branch.id });
    const [p] = await db.insert(schema.part).values({ garageId: ids[0]!, partNumber: "EO-5W30", name: "Engine Oil 5W-30", unit: "litre", sellingPrice: 520_00 }).returning({ id: schema.part.id });
    branchId = b!.id;
    partId = p!.id;
    await db.insert(schema.stockLevel).values({ garageId: ids[0]!, branchId, partId, onHand: "2" });
  });

  afterAll(async () => {
    if (ids.length) await db.delete(schema.garage).where(inArray(schema.garage.id, ids));
    await pool.end();
  });

  it("now() is the current instant", async () => {
    const v = await one(d.now());
    expect(Math.abs(new Date(v as string).getTime() - Date.now())).toBeLessThan(60_000);
  });

  it("istDate() turns the day at IST midnight, not UTC", async () => {
    expect(await one(d.istDate(d.instant(new Date("2026-12-10T18:00:00Z"))))).toBe("2026-12-10"); // 23:30 IST
    expect(await one(d.istDate(d.instant(new Date("2026-12-10T18:45:00Z"))))).toBe("2026-12-11"); // 00:15 IST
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
    const where = and(eq(schema.stockLevel.partId, partId), eq(schema.stockLevel.branchId, branchId));
    await db.update(schema.stockLevel).set({ onHand: sql`${schema.stockLevel.onHand} + ${d.qty("1.5")}` }).where(where);
    const [row] = await db.select({ onHand: schema.stockLevel.onHand }).from(schema.stockLevel).where(where);
    expect(toMilli(row!.onHand)).toBe(3500);
  });
});
