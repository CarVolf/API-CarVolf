import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { eq } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "@bms-carvolf/database/schema";
import { nextSequenceValue } from "@bms-carvolf/core/server/db/sequence";

/**
 * Runs against a real Postgres (TEST_DATABASE_URL, migrated). CI provides one; locally,
 * point it at `npm run db:local`. Skipped when unset.
 */
const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("document sequence (integration)", () => {
  const pool = new Pool({ connectionString: url, max: 10 });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  let garageId = "";

  beforeAll(async () => {
    const [g] = await db
      .insert(schema.garage)
      .values({ code: `TST${Date.now().toString().slice(-8)}`, name: "Sequence Test Garage" })
      .returning({ id: schema.garage.id });
    garageId = g!.id;
  });

  afterAll(async () => {
    if (garageId) await db.delete(schema.garage).where(eq(schema.garage.id, garageId));
    await pool.end();
  });

  it("hands out gap-free, unique numbers under concurrency", async () => {
    const results = await Promise.all(
      Array.from({ length: 40 }, () => db.transaction((tx) => nextSequenceValue(tx, garageId, "invoice", "2026-27"))),
    );
    expect([...results].sort((a, b) => a - b)).toEqual(Array.from({ length: 40 }, (_, i) => i + 1));
  });

  it("returns the number when the transaction rolls back", async () => {
    await expect(
      db.transaction(async (tx) => {
        await nextSequenceValue(tx, garageId, "receipt", "2026-27");
        throw new Error("rollback");
      }),
    ).rejects.toThrow("rollback");
    const n = await db.transaction((tx) => nextSequenceValue(tx, garageId, "receipt", "2026-27"));
    expect(n).toBe(1);
  });
});
