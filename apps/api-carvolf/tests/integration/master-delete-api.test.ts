import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { eq, sql } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "@bms-carvolf/database/schema";

/*
 * Deleting a state, city, part brand or part category from the Console app while something still
 * points at it: a plain refusal, whichever error code this Postgres gives (23503 or 23001). The real
 * routes and database run; the console session (two-step sign-in, console-api-auth.test.ts) is given.
 */
const admin = vi.hoisted(() => ({ id: "" }));
vi.mock("next/headers", () => ({ headers: async () => new Headers(), cookies: async () => ({ get: () => undefined, getAll: () => [], has: () => false, set: () => undefined, delete: () => undefined }) }));
vi.mock("next/cache", () => ({ cacheLife: () => undefined, cacheTag: () => undefined, updateTag: () => undefined, revalidateTag: () => undefined, revalidatePath: () => undefined }));
vi.mock("@bms-carvolf/core/server/rate-limit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@bms-carvolf/core/server/rate-limit")>()),
  limitByUser: async () => ({ allowed: true }),
}));
vi.mock("@bms-carvolf/core/server/auth/session", async (importOriginal) => {
  const ctx = async () => ({ user: { id: admin.id, name: "Asha Rao", email: "asha@example.test" }, platform: { role: "super_admin", areas: [] } });
  return { ...(await importOriginal<typeof import("@bms-carvolf/core/server/auth/session")>()), getContext: ctx, assertPlatform: ctx, requirePlatform: ctx };
});

const url = process.env.TEST_DATABASE_URL;
const saved = { surface: process.env.APP_SURFACE, flag: process.env.CONSOLE_API_ENABLED };
type Handler = (request: Request, route: { params: Promise<{ id: string }> }) => Promise<Response>;
const FILES = import.meta.glob<{ DELETE: Handler }>("../../src/app/api/console/v1/master/{locations,parts}/*/[[]id[]]/route.ts");

describe.skipIf(!url)("deleting master rows that are in use (integration)", () => {
  const pool = new Pool({ connectionString: url, max: 1 });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  const stamp = Date.now().toString().slice(-8);
  let stateId = "";
  let insurerId = "";

  async function remove(path: string, id: string) {
    const handler = (await FILES[`../../src/app/api/console/v1/master/${path}/[id]/route.ts`]!()).DELETE;
    const res = await handler(new Request(`http://localhost:6003/api/console/v1/master/${path}/${id}`, { method: "DELETE", headers: { authorization: "Bearer t.s" } }), { params: Promise.resolve({ id }) });
    return { status: res.status, json: await res.json() };
  }

  beforeAll(async () => {
    process.env.APP_SURFACE = "console";
    process.env.CONSOLE_API_ENABLED = "true";
    admin.id = `md-${stamp}`;
    await db.insert(schema.user).values({ id: admin.id, name: "Asha Rao", email: `${admin.id}@example.test` });
    stateId = (await db.insert(schema.state).values({ name: `Master Delete State ${stamp}`, code: "ZW", gstCode: "94" }).returning())[0]!.id;
    insurerId = (await db.insert(schema.insurer).values({ name: `Safe Insurance MD ${stamp}` }).returning())[0]!.id;
  });
  afterAll(async () => {
    for (const [k, v] of [["APP_SURFACE", saved.surface], ["CONSOLE_API_ENABLED", saved.flag]] as const) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    if (insurerId) await db.delete(schema.insurer).where(eq(schema.insurer.id, insurerId));
    if (stateId) await db.delete(schema.state).where(eq(schema.state.id, stateId));
    await db.delete(schema.securityEvent).where(eq(schema.securityEvent.userId, admin.id));
    await db.delete(schema.user).where(eq(schema.user.id, admin.id));
    await pool.end();
  });

  it("refuses a state an insurer has an office in, then deletes it once the office is gone", async () => {
    await db.insert(schema.insurerOffice).values({ insurerId, stateId, gstin: "94AABCS1429B1ZX" });
    expect(await remove("locations/states", stateId)).toMatchObject({ status: 409, json: { error: { message: "This state is still in use, so it can't be deleted." } } });
    await db.delete(schema.insurerOffice).where(eq(schema.insurerOffice.insurerId, insurerId));
    expect((await remove("locations/states", stateId)).status).toBe(200);
  });

  it.each([
    ["locations/cities", "city", "city", async () => {
      stateId = (await db.insert(schema.state).values({ name: `Master Delete State ${stamp} B`, code: "ZV", gstCode: "93" }).returning())[0]!.id;
      return (await db.insert(schema.city).values({ stateId, name: `Baner ${stamp}` }).returning())[0]!.id;
    }],
    ["parts/brands", "part_brand_master", "brand", async () => (await db.insert(schema.partBrandMaster).values({ name: `Bosch ${stamp}` }).returning())[0]!.id],
    ["parts/categories", "part_category_master", "category", async () => (await db.insert(schema.partCategoryMaster).values({ name: `Lamps ${stamp}` }).returning())[0]!.id],
  ] as const)("refuses in %s when something its own check doesn't know points at the row", async (path, table, noun, add) => {
    const id = await add();
    // Stands in for a record added between the check and the delete.
    const link = `master_link_${stamp}`;
    await db.execute(sql.raw(`create table "${link}" (row_id uuid references "${table}"(id) on delete restrict)`));
    try {
      await db.execute(sql.raw(`insert into "${link}" values ('${id}')`));
      const r = await remove(path, id);
      expect(r.status, JSON.stringify(r.json)).toBe(409);
      expect(r.json.error.message).toMatch(new RegExp(`^This .*${noun} is still in use, so it can't be deleted\\.$`));
    } finally {
      await db.execute(sql.raw(`drop table "${link}"`));
    }
    expect((await remove(path, id)).status).toBe(200);
  });
});
