import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { eq, sql } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "@bms-carvolf/database/schema";

/*
 * Brand colour: the owner's action (Garage Profile E plus an `active` subscription, enforced on the
 * server), the database check, and GET /api/v1/me → garage.brandColor. The session and the API
 * wrapper are faked; the action, the store and the route body run against the database.
 */
const url = process.env.TEST_DATABASE_URL;

const auth = vi.hoisted(() => ({ ctx: null as null | Record<string, unknown>, asked: [] as [string, string][] }));
vi.mock("@bms-carvolf/core/server/auth/session", () => {
  class ForbiddenError extends Error {}
  return {
    ForbiddenError,
    assertCan: async (module: string, right: string) => {
      auth.asked.push([module, right]);
      const perms = (auth.ctx?.access as { permissions: Record<string, string[]> }).permissions;
      if (!perms[module]?.includes(right)) throw new ForbiddenError("You don't have access to do that.");
      return auth.ctx;
    },
  };
});
vi.mock("@bms-carvolf/core/server/api/handler", async (real) => ({
  ...(await real<typeof import("@bms-carvolf/core/server/api/handler")>()),
  apiRoute: (handler: (request: Request, ctx: unknown) => Promise<Response>) => (request: Request) => handler(request, auth.ctx),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined, cacheLife: () => undefined, cacheTag: () => undefined }));

describe.skipIf(!url)("garage brand colour (integration)", () => {
  const pool = new Pool({ connectionString: url, max: 1 });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  const stamp = Date.now().toString().slice(-8);
  const userId = `brand-${stamp}`;
  let garageId = "";
  let planId = "";
  let subId = "";

  const ctxFor = (rights: string[]) => ({
    user: { id: userId, name: "Imran Shaikh", email: `${userId}@example.test` },
    memberships: [],
    garage: { id: garageId, name: "Brand Test Garage", code: `BR${stamp}`, status: "active" },
    branch: null,
    branches: [],
    staff: { id: "00000000-0000-7000-8000-000000000001", name: "Imran Shaikh", roleKey: "garage_admin", roleName: "Garage Admin" },
    access: { modules: ["garage_profile"], permissions: { garage_profile: rights } },
  });
  const setStatus = (status: "trialing" | "active" | "past_due" | "cancelled" | "expired") =>
    db.update(schema.garageSubscription).set({ status }).where(eq(schema.garageSubscription.id, subId));
  const saved = async () => (await db.select({ c: schema.garage.brandColor }).from(schema.garage).where(eq(schema.garage.id, garageId)))[0]!.c;
  async function me() {
    const { GET } = await import("@/app/api/v1/me/route");
    const res = await (GET as unknown as (r: Request) => Promise<Response>)(new Request("http://localhost/api/v1/me"));
    return ((await res.json()) as { data: { garage: Record<string, unknown> } }).data.garage;
  }

  beforeAll(async () => {
    await db.insert(schema.user).values({ id: userId, name: "Imran Shaikh", email: `${userId}@example.test` });
    const [g] = await db.insert(schema.garage).values({ code: `BR${stamp}`, name: "Brand Test Garage", status: "active" }).returning();
    garageId = g!.id;
    const [p] = await db.insert(schema.plan).values({ code: `brand-${stamp}`, name: "Brand Plan" }).returning();
    planId = p!.id;
    const now = Date.now();
    const [s] = await db
      .insert(schema.garageSubscription)
      .values({ garageId, planId, status: "trialing", currentPeriodStart: new Date(now - 864e5), currentPeriodEnd: new Date(now + 30 * 864e5) })
      .returning();
    subId = s!.id;
  });

  beforeEach(() => {
    auth.ctx = ctxFor(["view", "edit"]);
    auth.asked = [];
  });

  afterAll(async () => {
    if (garageId) {
      await db.delete(schema.activityLog).where(eq(schema.activityLog.garageId, garageId));
      await db.delete(schema.garage).where(eq(schema.garage.id, garageId));
    }
    if (planId) await db.delete(schema.plan).where(eq(schema.plan.id, planId));
    await db.delete(schema.user).where(eq(schema.user.id, userId));
    await pool.end();
    await (globalThis as { pool?: Pool }).pool?.end();
  });

  it.each(["trialing", "past_due", "cancelled", "expired"] as const)("refuses to set a colour on a %s subscription", async (status) => {
    await setStatus(status);
    const { updateBrandColor } = await import("@bms-carvolf/core/features/garage-profile/actions");
    const r = await updateBrandColor({ brandColor: "#E11D48" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fieldErrors?.brandColor?.[0]).toMatch(/active subscription/);
    expect(await saved()).toBeNull();
  });

  it("needs Garage Profile edit rights", async () => {
    await setStatus("active");
    auth.ctx = ctxFor(["view"]);
    const { updateBrandColor } = await import("@bms-carvolf/core/features/garage-profile/actions");
    expect((await updateBrandColor({ brandColor: "#E11D48" })).ok).toBe(false);
    expect(auth.asked).toEqual([["garage_profile", "edit"]]);
    expect(await saved()).toBeNull();
  });

  it("rejects a malformed colour", async () => {
    await setStatus("active");
    const { updateBrandColor } = await import("@bms-carvolf/core/features/garage-profile/actions");
    const r = await updateBrandColor({ brandColor: "red" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fieldErrors?.brandColor).toBeDefined();
  });

  it("saves the colour uppercase on an active subscription and logs it", async () => {
    await setStatus("active");
    const { updateBrandColor } = await import("@bms-carvolf/core/features/garage-profile/actions");
    expect(await updateBrandColor({ brandColor: "#e11d48" })).toMatchObject({ ok: true, data: { brandColor: "#E11D48" } });
    expect(await saved()).toBe("#E11D48");
    const logs = await db.select().from(schema.activityLog).where(eq(schema.activityLog.garageId, garageId));
    expect(logs.some((l) => l.summary === "Set brand colour to #E11D48")).toBe(true);
  });

  it("returns garage.brandColor from /me only while the subscription is active", async () => {
    await setStatus("active");
    expect(await me()).toEqual({ id: garageId, name: "Brand Test Garage", code: `BR${stamp}`, status: "active", brandColor: "#E11D48" });
    for (const status of ["trialing", "past_due", "expired"] as const) {
      await setStatus(status);
      expect((await me()).brandColor).toBeNull();
    }
    // The lapse turned it off without clearing it: renewing brings it back.
    expect(await saved()).toBe("#E11D48");
    await setStatus("active");
    expect((await me()).brandColor).toBe("#E11D48");
  });

  it("lets the owner reset to default even after the subscription lapses", async () => {
    await setStatus("past_due");
    const { updateBrandColor } = await import("@bms-carvolf/core/features/garage-profile/actions");
    expect(await updateBrandColor({ brandColor: null })).toMatchObject({ ok: true, data: { brandColor: null } });
    expect(await saved()).toBeNull();
    await setStatus("active");
    expect((await me()).brandColor).toBeNull();
  });

  it("is refused by the database when the value isn't #RRGGBB", async () => {
    const err = await db.execute(sql`update garage set brand_color = 'red' where id = ${garageId}`).then(
      () => null,
      (e: unknown) => e as { cause?: { constraint?: string } },
    );
    expect(err?.cause?.constraint).toBe("garage_brand_color_hex");
  });
});
