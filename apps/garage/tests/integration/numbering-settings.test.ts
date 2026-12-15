import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { and, eq } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "@bms-carvolf/database/schema";

/* Settings → Numbering: CarVolf Super Admin (support mode) changes a series' prefix and next number. */

const url = process.env.TEST_DATABASE_URL;

const auth = vi.hoisted(() => ({ ctx: null as unknown }));
vi.mock("@bms-carvolf/core/server/auth/session", () => {
  class ForbiddenError extends Error {}
  return { ForbiddenError, assertGarage: async () => auth.ctx };
});
vi.mock("next/cache", () => ({ revalidatePath: () => undefined, cacheLife: () => undefined, cacheTag: () => undefined }));

describe.skipIf(!url)("numbering settings (integration)", () => {
  const pool = new Pool({ connectionString: url, max: 1 });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  const stamp = Date.now().toString().slice(-8);
  const userId = `num-${stamp}`;
  let garageId = "";
  let code = "";
  const ctx = (support: boolean) => ({
    user: { id: userId, name: "CarVolf Admin", email: `${userId}@example.test` },
    garage: { id: garageId, name: "Numbering Garage", code, status: "active" },
    staff: { id: "00000000-0000-7000-8000-000000000000", name: "CarVolf Support", roleKey: "garage_admin", roleName: "CarVolf Support" },
    branch: null,
    access: { modules: ["settings"], permissions: { settings: ["view", "edit", "settings"] } },
    support,
    platform: support ? { role: "super_admin", areas: [] } : null,
  });

  beforeAll(async () => {
    await db.insert(schema.user).values({ id: userId, name: "CarVolf Admin", email: `${userId}@example.test` });
    code = `NUM${stamp}`;
    const [g] = await db.insert(schema.garage).values({ code, name: "Numbering Garage" }).returning();
    garageId = g!.id;
    await db.insert(schema.customer).values({ garageId, code: "CU-0007", name: "Asha", phone: "+919800000007" });
  });

  afterAll(async () => {
    if (garageId) {
      await db.delete(schema.activityLog).where(eq(schema.activityLog.garageId, garageId));
      await db.delete(schema.garage).where(eq(schema.garage.id, garageId));
    }
    await db.delete(schema.user).where(eq(schema.user.id, userId));
    await pool.end();
    await (globalThis as { pool?: Pool }).pool?.end();
  });

  it("is refused outside Super Admin support mode", async () => {
    auth.ctx = ctx(false);
    const { saveNumberingSeries } = await import("@bms-carvolf/core/features/settings/numbering-actions");
    expect((await saveNumberingSeries({ kind: "invoice", prefix: "TAX", next: 1 })).ok).toBe(false);
  });

  it("changes a prefix and next number, and the next document uses them", async () => {
    auth.ctx = ctx(true);
    const { saveNumberingSeries } = await import("@bms-carvolf/core/features/settings/numbering-actions");
    const r = await saveNumberingSeries({ kind: "invoice", prefix: "tax", next: 500 });
    expect(r).toMatchObject({ ok: true, data: { nextNumber: "TAX-0500" } });
    const { allocateNumber } = await import("@bms-carvolf/core/server/db/sequence");
    expect(await db.transaction((tx) => allocateNumber(tx, { garageId, garageCode: code, kind: "invoice" }))).toBe("TAX-0500");
    const [seq] = await db.select().from(schema.documentSequence).where(and(eq(schema.documentSequence.garageId, garageId), eq(schema.documentSequence.kind, "invoice")));
    expect(seq!.nextValue).toBe(501);
  });

  it("never lets a number be issued twice and keeps prefixes unique", async () => {
    auth.ctx = ctx(true);
    const { saveNumberingSeries } = await import("@bms-carvolf/core/features/settings/numbering-actions");
    const low = await saveNumberingSeries({ kind: "customer", next: 7 });
    expect(low.ok).toBe(false);
    if (!low.ok) expect(low.fieldErrors?.next?.[0]).toMatch(/CU-0007 is already used/);
    expect((await saveNumberingSeries({ kind: "customer", next: 8 })).ok).toBe(true);
    const dup = await saveNumberingSeries({ kind: "estimate", prefix: "TAX", next: 1 });
    expect(dup.ok).toBe(false);
    if (!dup.ok) expect(dup.fieldErrors?.prefix?.[0]).toMatch(/already the prefix/);
  });
});
