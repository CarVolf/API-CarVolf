import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { and, eq, sql } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "@bms-carvolf/database/schema";
import { assertNotInUnit, BusyError, createUnitRunner, UnitOfWorkError, type UnitOfWork } from "@bms-carvolf/core/server/db/unit-of-work";
import { StockError } from "@bms-carvolf/core/server/inventory/stock";
import { dialect } from "@bms-carvolf/core/server/db/dialect";
import type { Tx } from "@bms-carvolf/core/server/db/types";
import { fromMilli, toMilli } from "@bms-carvolf/core/lib/quantity";

/*
 * Unit of work on Postgres (ADR 0002 §3.1, phase 1). Two parts:
 * - the contract: deferred staged writes, ordered guards, rollback, after-commit effects, nesting;
 * - two real helpers ported to it (adjustStock, nextSequenceValue), here only, to check the design
 *   against production logic before phase 2 converts the real ones.
 *
 * Concurrency tests need a database that runs transactions in parallel. PGlite (npm run db:local)
 * runs whole transactions one after another, so a lock test there passes without any lock. The
 * suite measures that first (lost updates without a lock) and skips the concurrency tests with a
 * reason when nothing is lost. CI's Postgres runs them.
 */
const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("unit of work (integration)", () => {
  const pool = new Pool({ connectionString: url, max: 10 });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  const { runForGarage, runForPlatform } = createUnitRunner(db);
  let garageId = "";
  let otherGarageId = "";
  let s = { garageId: "", branchId: "", partId: "" };
  let concurrent = false;

  const level = async () => {
    const [row] = await db
      .select({ onHand: schema.stockLevel.onHand, reserved: schema.stockLevel.reserved })
      .from(schema.stockLevel)
      .where(and(eq(schema.stockLevel.garageId, s.garageId), eq(schema.stockLevel.partId, s.partId), eq(schema.stockLevel.branchId, s.branchId)));
    return row;
  };
  const setOnHand = (q: string) =>
    db
      .update(schema.stockLevel)
      .set({ onHand: q, reserved: "0" })
      .where(and(eq(schema.stockLevel.garageId, s.garageId), eq(schema.stockLevel.partId, s.partId), eq(schema.stockLevel.branchId, s.branchId)));

  beforeAll(async () => {
    const stamp = Date.now().toString().slice(-8);
    const [g] = await db.insert(schema.garage).values({ code: `UOW${stamp}`, name: "Unit of Work Test Garage" }).returning({ id: schema.garage.id });
    const [g2] = await db.insert(schema.garage).values({ code: `UOX${stamp}`, name: "Second Test Garage" }).returning({ id: schema.garage.id });
    garageId = g!.id;
    otherGarageId = g2!.id;
    const [b] = await db.insert(schema.branch).values({ garageId, code: "T1", name: "Test Branch" }).returning({ id: schema.branch.id });
    const [p] = await db.insert(schema.part).values({ garageId, partNumber: "BP-F", name: "Brake Pads (Front)", unit: "set", sellingPrice: 1850_00 }).returning({ id: schema.part.id });
    s = { garageId, branchId: b!.id, partId: p!.id };
    await db.insert(schema.stockLevel).values({ ...s, onHand: "0" });

    // Does this database run transactions in parallel? Read, wait, write, with no lock.
    await setOnHand("0");
    await Promise.all(
      Array.from({ length: 10 }, () =>
        db.transaction(async (tx) => {
          const [r] = await tx.select({ onHand: schema.stockLevel.onHand }).from(schema.stockLevel).where(eq(schema.stockLevel.partId, s.partId));
          await new Promise((res) => setTimeout(res, 20));
          await tx.update(schema.stockLevel).set({ onHand: fromMilli(toMilli(r!.onHand) + 1000) }).where(eq(schema.stockLevel.partId, s.partId));
        }),
      ),
    );
    concurrent = toMilli((await level())!.onHand) < 10_000;
    if (!concurrent && process.env.CI) throw new Error("CI's test database runs transactions one at a time, so the unit-of-work concurrency tests would prove nothing. Use real Postgres.");
    if (!concurrent) console.warn("unit-of-work: this database runs transactions one at a time (PGlite?); concurrency tests are skipped. CI's Postgres runs them.");
  }, 60_000);

  afterAll(async () => {
    if (garageId) await db.delete(schema.garage).where(eq(schema.garage.id, garageId));
    if (otherGarageId) await db.delete(schema.garage).where(eq(schema.garage.id, otherGarageId));
    await pool.end();
  });

  const levelWhere = () => and(eq(schema.stockLevel.garageId, s.garageId), eq(schema.stockLevel.partId, s.partId), eq(schema.stockLevel.branchId, s.branchId));

  describe("contract", () => {
    it("runs staged writes at commit, in order, and returns the unit's value", async () => {
      await setOnHand("0");
      const out = await runForGarage(garageId, async (u) => {
        u.stage(u.write.update(schema.stockLevel).set({ onHand: "4" }).where(levelWhere()));
        u.stage(u.write.update(schema.stockLevel).set({ onHand: sql`${schema.stockLevel.onHand} + 1.5` }).where(levelWhere()));
        return "done";
      });
      expect(out).toBe("done");
      expect((await level())!.onHand).toBe("5.500");
    });

    it("keeps staged writes invisible to the unit's own reads", async () => {
      await setOnHand("1");
      await runForGarage(garageId, async (u) => {
        u.stage(u.write.update(schema.stockLevel).set({ onHand: "9" }).where(levelWhere()));
        const [r] = await u.read.select({ onHand: schema.stockLevel.onHand }).from(schema.stockLevel).where(levelWhere());
        expect(r!.onHand).toBe("1.000");
      });
      expect((await level())!.onHand).toBe("9.000");
    });

    it("throws when a staged write is awaited, and commits nothing", async () => {
      await setOnHand("2");
      await expect(
        runForGarage(garageId, async (u) => {
          await u.write.update(schema.stockLevel).set({ onHand: "7" }).where(levelWhere());
        }),
      ).rejects.toBeInstanceOf(UnitOfWorkError);
      expect((await level())!.onHand).toBe("2.000");
    });

    it("rolls back every staged write when a guard fails, throws the guard's error, and skips effects", async () => {
      await setOnHand("3");
      let effectRan = false;
      await expect(
        runForGarage(garageId, async (u) => {
          u.stage(u.write.update(schema.stockLevel).set({ onHand: "8" }).where(levelWhere()));
          u.guard(sql`exists (select 1 from ${schema.stockLevel} where ${levelWhere()} and ${schema.stockLevel.onHand} = 99)`, () => new StockError("Stock changed. Try again."));
          u.afterCommit(() => {
            effectRan = true;
          });
        }),
      ).rejects.toThrow(new StockError("Stock changed. Try again."));
      expect((await level())!.onHand).toBe("3.000");
      expect(effectRan).toBe(false);
    });

    it("checks a guard at its place in the step order, before the write that follows it", async () => {
      await setOnHand("3");
      await runForGarage(garageId, async (u) => {
        u.guard(sql`exists (select 1 from ${schema.stockLevel} where ${levelWhere()} and ${schema.stockLevel.onHand} = 3)`, () => new Error("should hold"));
        u.stage(u.write.update(schema.stockLevel).set({ onHand: "4" }).where(levelWhere()));
        u.guard(sql`exists (select 1 from ${schema.stockLevel} where ${levelWhere()} and ${schema.stockLevel.onHand} = 4)`, () => new Error("should hold after"));
      });
      expect((await level())!.onHand).toBe("4.000");
    });

    it("rolls back when the unit throws, and runs effects only after a commit", async () => {
      await setOnHand("1");
      const ran: string[] = [];
      await expect(
        runForGarage(garageId, async (u) => {
          u.stage(u.write.update(schema.stockLevel).set({ onHand: "6" }).where(levelWhere()));
          u.afterCommit(() => void ran.push("failed unit"));
          throw new Error("decided not to");
        }),
      ).rejects.toThrow("decided not to");
      expect((await level())!.onHand).toBe("1.000");
      await runForGarage(garageId, async (u) => {
        u.afterCommit(async () => {
          ran.push("first");
          throw new Error("email service down");
        });
        u.afterCommit(() => void ran.push("second"));
      });
      expect(ran).toEqual(["first", "second"]); // a failing effect is logged, and the next still runs
    });

    it("lets u.read only read, even when cast to a transaction", async () => {
      await setOnHand("1");
      await expect(
        runForGarage(garageId, async (u) => {
          const tx = u.read as unknown as Tx; // what an unconverted helper would receive
          await tx.update(schema.stockLevel).set({ onHand: "9" }).where(levelWhere());
        }),
      ).rejects.toBeInstanceOf(UnitOfWorkError);
      await expect(runForGarage(garageId, async (u) => (u.read as unknown as Tx).execute(sql`select 1`))).rejects.toBeInstanceOf(UnitOfWorkError);
      expect((await level())!.onHand).toBe("1.000");
    });

    it("refuses nested units and transactions inside a unit", async () => {
      await expect(runForGarage(garageId, () => runForGarage(garageId, async () => 1))).rejects.toBeInstanceOf(UnitOfWorkError);
      await expect(runForGarage(garageId, async () => assertNotInUnit("db.transaction()"))).rejects.toBeInstanceOf(UnitOfWorkError);
      expect(() => assertNotInUnit("db.transaction()")).not.toThrow();
    });

    it("lets a platform unit take one garage lock after its own, and no second garage", async () => {
      await runForPlatform("garage_code", async (u) => {
        await u.forGarage(garageId);
        await u.forGarage(garageId); // same garage again is fine
        await expect(u.forGarage(otherGarageId)).rejects.toBeInstanceOf(UnitOfWorkError);
      });
    });

    it("times out a unit queued behind a long one for the same garage", async () => {
      let release!: () => void;
      const holding = runForGarage(garageId, () => new Promise<void>((r) => (release = r)));
      await new Promise((r) => setTimeout(r, 50));
      await expect(runForGarage(garageId, async () => 1, { lockTimeoutMs: 100 })).rejects.toBeInstanceOf(BusyError);
      release();
      await holding;
      expect(await runForGarage(garageId, async () => 2)).toBe(2); // the queue recovers
    });
  });

  /* Ports of two production helpers onto the unit of work, to test the design (not wired in). */

  /** adjustStock (server/inventory/stock.ts) as a unit-of-work step: read, decide, guard, stage. */
  async function adjustStockInUnit(u: UnitOfWork, sc: typeof s, change: { quantity: string; reason: "opening" | "damaged" }) {
    const where = and(eq(schema.stockLevel.garageId, sc.garageId), eq(schema.stockLevel.partId, sc.partId), eq(schema.stockLevel.branchId, sc.branchId));
    const [row] = await u.read.select({ onHand: schema.stockLevel.onHand, reserved: schema.stockLevel.reserved }).from(schema.stockLevel).where(where);
    const seen = { onHand: toMilli(row!.onHand), reserved: toMilli(row!.reserved) };
    const qty = toMilli(change.quantity);
    const onHand = seen.onHand + qty;
    if (qty < 0 && onHand < seen.reserved) throw new StockError(`Only ${fromMilli(Math.max(seen.onHand - seen.reserved, 0))} can be removed.`);
    // Backstop for writers that bypass the garage lock: the row must still hold what was read.
    u.guard(
      sql`exists (select 1 from ${schema.stockLevel} where ${where} and ${schema.stockLevel.onHand} = ${dialect().qty(fromMilli(seen.onHand))} and ${schema.stockLevel.reserved} = ${dialect().qty(fromMilli(seen.reserved))})`,
      () => new StockError("Stock changed while saving. Try again."),
    );
    u.stage(
      u.write.insert(schema.stockMovement).values({ garageId: sc.garageId, branchId: sc.branchId, partId: sc.partId, quantity: change.quantity, reason: change.reason }),
      u.write.update(schema.stockLevel).set({ onHand: fromMilli(onHand) }).where(where),
    );
    return { onHand: fromMilli(onHand), available: fromMilli(onHand - seen.reserved) };
  }

  /** nextSequenceValue (server/db/sequence.ts): gap-free, with the number known before commit. */
  async function nextNumberInUnit(u: UnitOfWork, gId: string, kind: "invoice", period: string) {
    const key = and(eq(schema.documentSequence.garageId, gId), eq(schema.documentSequence.kind, kind), eq(schema.documentSequence.period, period));
    const [row] = await u.read.select({ next: schema.documentSequence.nextValue }).from(schema.documentSequence).where(key);
    const n = Number(row?.next ?? 1);
    u.guard(
      row
        ? sql`exists (select 1 from ${schema.documentSequence} where ${key} and ${schema.documentSequence.nextValue} = ${n})`
        : sql`not exists (select 1 from ${schema.documentSequence} where ${key})`,
      () => new Error("The number series moved while saving. Try again."),
    );
    u.stage(
      row
        ? u.write.update(schema.documentSequence).set({ nextValue: n + 1 }).where(key)
        : u.write.insert(schema.documentSequence).values({ garageId: gId, kind, period, nextValue: n + 1 }),
    );
    return n;
  }

  describe("ported helpers", () => {
    it("adjusts stock and writes the ledger in one commit", async () => {
      await setOnHand("10.5");
      const r = await runForGarage(garageId, (u) => adjustStockInUnit(u, s, { quantity: "-2", reason: "damaged" }));
      expect(r).toEqual({ onHand: "8.5", available: "8.5" });
      expect((await level())!.onHand).toBe("8.500");
    });

    it("hands out consecutive numbers, and a rolled-back unit gives its number back", async () => {
      const period = `T${Date.now()}`;
      const a = await runForGarage(garageId, (u) => nextNumberInUnit(u, garageId, "invoice", period));
      await expect(
        runForGarage(garageId, async (u) => {
          await nextNumberInUnit(u, garageId, "invoice", period);
          throw new Error("invoice failed validation");
        }),
      ).rejects.toThrow();
      const b = await runForGarage(garageId, (u) => nextNumberInUnit(u, garageId, "invoice", period));
      expect([a, b]).toEqual([1, 2]);
    });
  });

  describe("concurrency (needs a database that runs transactions in parallel)", () => {
    it("serialises parallel read-decide-write units for one garage: nothing lost", async (ctx) => {
      if (!concurrent) ctx.skip();
      await setOnHand("0");
      await Promise.all(
        Array.from({ length: 20 }, () =>
          runForGarage(garageId, async (u) => {
            const [r] = await u.read.select({ onHand: schema.stockLevel.onHand }).from(schema.stockLevel).where(levelWhere());
            await new Promise((res) => setTimeout(res, 10));
            u.stage(u.write.update(schema.stockLevel).set({ onHand: fromMilli(toMilli(r!.onHand) + 1000) }).where(levelWhere()));
          }),
        ),
      );
      expect((await level())!.onHand).toBe("20.000");
    });

    it("serialises across server instances (two runners, two pools) through the database lock", async (ctx) => {
      if (!concurrent) ctx.skip();
      const pool2 = new Pool({ connectionString: url, max: 10 });
      const other = createUnitRunner(drizzle(pool2, { schema, casing: "snake_case" }));
      try {
        await setOnHand("0");
        const inc = (run: typeof runForGarage) =>
          run(garageId, async (u) => {
            const [r] = await u.read.select({ onHand: schema.stockLevel.onHand }).from(schema.stockLevel).where(levelWhere());
            await new Promise((res) => setTimeout(res, 10));
            u.stage(u.write.update(schema.stockLevel).set({ onHand: fromMilli(toMilli(r!.onHand) + 1000) }).where(levelWhere()));
          });
        await Promise.all(Array.from({ length: 20 }, (_, i) => inc(i % 2 ? runForGarage : other.runForGarage)));
        expect((await level())!.onHand).toBe("20.000");
      } finally {
        await pool2.end();
      }
    });

    it("gives the database lock timeout as BusyError to another instance", async (ctx) => {
      if (!concurrent) ctx.skip();
      const pool2 = new Pool({ connectionString: url, max: 2 });
      const other = createUnitRunner(drizzle(pool2, { schema, casing: "snake_case" }));
      try {
        let release!: () => void;
        const holding = runForGarage(garageId, () => new Promise<void>((r) => (release = r)));
        await new Promise((r) => setTimeout(r, 100));
        await expect(other.runForGarage(garageId, async () => 1, { lockTimeoutMs: 200 })).rejects.toBeInstanceOf(BusyError);
        release();
        await holding;
      } finally {
        await pool2.end();
      }
    });

    it("doesn't make one garage wait for another", async (ctx) => {
      if (!concurrent) ctx.skip();
      let release!: () => void;
      const holding = runForGarage(garageId, () => new Promise<void>((r) => (release = r)));
      await new Promise((r) => setTimeout(r, 50));
      const started = Date.now();
      await runForGarage(otherGarageId, async () => 1, { lockTimeoutMs: 1000 });
      expect(Date.now() - started).toBeLessThan(500);
      release();
      await holding;
    });

    it("ported adjustStock never oversells under parallel removals", async (ctx) => {
      if (!concurrent) ctx.skip();
      await setOnHand("10.5");
      const attempts = await Promise.allSettled(
        Array.from({ length: 8 }, () => runForGarage(garageId, (u) => adjustStockInUnit(u, s, { quantity: "-2", reason: "damaged" }))),
      );
      expect(attempts.filter((a) => a.status === "fulfilled")).toHaveLength(5);
      expect((await level())!.onHand).toBe("0.500");
    });

    it("ported numbering stays gap-free and unique under parallel units", async (ctx) => {
      if (!concurrent) ctx.skip();
      const period = `P${Date.now()}`;
      const numbers = await Promise.all(Array.from({ length: 15 }, () => runForGarage(garageId, (u) => nextNumberInUnit(u, garageId, "invoice", period))));
      expect([...numbers].sort((a, b) => a - b)).toEqual(Array.from({ length: 15 }, (_, i) => i + 1));
    });
  });
});
