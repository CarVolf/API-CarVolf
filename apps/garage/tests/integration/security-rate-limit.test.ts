import { afterAll, describe, expect, it } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { eq, like } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "@bms-carvolf/database/schema";

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("app rate limiter (integration)", () => {
  const pool = new Pool({ connectionString: url, max: 1 });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  const prefix = `app:test-${Date.now().toString(36)}`;
  const load = () => import("@bms-carvolf/core/server/rate-limit");

  afterAll(async () => {
    await db.delete(schema.rateLimit).where(like(schema.rateLimit.key, `${prefix}%`));
    await pool.end();
  });

  it("allows max requests per window, then refuses with the time left", async () => {
    const { limit } = await load();
    const key = `${prefix}:basic`;
    const rule = { max: 3, windowSec: 600 };
    const results = [];
    for (let i = 0; i < 5; i++) results.push(await limit(key, rule, db));
    expect(results.slice(0, 3).map((r) => r.allowed)).toEqual([true, true, true]);
    expect(results[3]).toMatchObject({ allowed: false });
    const refused = results[4] as { allowed: false; retryAfter: number };
    expect(refused.retryAfter).toBeGreaterThan(590);
    expect(refused.retryAfter).toBeLessThanOrEqual(600);
    // last_request holds the window end, so Better Auth's pruning never cuts a live window short.
    const [row] = await db.select().from(schema.rateLimit).where(eq(schema.rateLimit.key, key));
    expect(row!.lastRequest).toBeGreaterThan(Date.now() + 590_000);
    expect(row!.count).toBe(5);
  });

  it("starts a new window once the old one has ended", async () => {
    const { limit } = await load();
    const key = `${prefix}:expiry`;
    const rule = { max: 1, windowSec: 60 };
    expect((await limit(key, rule, db)).allowed).toBe(true);
    expect((await limit(key, rule, db)).allowed).toBe(false);
    await db.update(schema.rateLimit).set({ lastRequest: Date.now() - 1 }).where(eq(schema.rateLimit.key, key));
    expect(await limit(key, rule, db)).toMatchObject({ allowed: true, remaining: 0 });
  });

  it("counts concurrent requests atomically", async () => {
    const { limit } = await load();
    const key = `${prefix}:burst`;
    const results = await Promise.all(Array.from({ length: 12 }, () => limit(key, { max: 4, windowSec: 60 }, db)));
    expect(results.filter((r) => r.allowed)).toHaveLength(4);
  });

  it("keeps keys separate and prefixes them with app:", async () => {
    const { limit, limitAll } = await load();
    const rule = { max: 1, windowSec: 60 };
    expect((await limit(`${prefix}:k1`, rule, db)).allowed).toBe(true);
    expect((await limit(`${prefix}:k2`, rule, db)).allowed).toBe(true);
    const both = await limitAll([{ key: `${prefix}:k1`, rule }, { key: `${prefix}:k3`, rule }], db);
    expect(both).toMatchObject({ allowed: false });
    const bare = `test-${Date.now().toString(36)}-bare`;
    await limit(bare, rule, db);
    const [row] = await db.select().from(schema.rateLimit).where(eq(schema.rateLimit.key, `app:${bare}`));
    expect(row).toBeDefined();
    await db.delete(schema.rateLimit).where(eq(schema.rateLimit.key, `app:${bare}`));
  });
});
