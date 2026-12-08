import { afterAll, describe, expect, it } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { sql } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "@bms-carvolf/database/schema";
import { probeAuthSchema } from "@bms-carvolf/database/health";

/* The /api/health schema probe against a migrated database, and against one missing
   session.device_id (the column production lacked on 8 Dec 2026), dropped inside a rolled-back
   transaction so the shared test database is left as it was. */

const url = process.env.TEST_DATABASE_URL;

class Rollback extends Error {}

describe.skipIf(!url)("health schema probe (integration)", () => {
  const pool = new Pool({ connectionString: url, max: 1 });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  afterAll(() => pool.end());

  it("is ok on a fully migrated database", async () => {
    await expect(probeAuthSchema(db)).resolves.toBe("ok");
  });

  it("reports a mismatch when a declared auth column is missing", async () => {
    let result: string | undefined;
    await db
      .transaction(async (tx) => {
        await tx.execute(sql`alter table "session" drop column "device_id"`);
        result = await probeAuthSchema(tx);
        throw new Rollback();
      })
      .catch((err) => {
        if (!(err instanceof Rollback)) throw err;
      });
    expect(result).toBe("mismatch");
    await expect(probeAuthSchema(db)).resolves.toBe("ok");
  });
});
