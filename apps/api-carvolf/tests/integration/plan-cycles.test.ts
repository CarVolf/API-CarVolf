import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { and, eq, inArray, like } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "@bms-carvolf/database/schema";
import type { Db } from "@bms-carvolf/core/server/db";
import type { GarageContext, PlatformContext } from "@bms-carvolf/core/server/auth/session";
import { provisionSchema } from "@bms-carvolf/core/features/platform/garages/schemas";
import type { LoginDirectory } from "@bms-carvolf/core/features/platform/provision";

/*
 * Plan billing cycles through the console's real plan and subscription routes, and the garage side's
 * plan list and switch. Requests without billingCycle stand for the console app from before
 * 24 Dec 2026. Only the signed-in session and the rate limit are faked.
 */
const url = process.env.TEST_DATABASE_URL;
const saved = { surface: process.env.APP_SURFACE, flag: process.env.CONSOLE_API_ENABLED };

const auth = vi.hoisted(() => ({ platform: null as unknown, garage: null as unknown }));
vi.mock("@bms-carvolf/core/server/auth/session", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@bms-carvolf/core/server/auth/session")>()),
  getContext: async () => auth.platform,
  assertPlatform: async () => auth.platform,
  requirePlatform: async () => auth.platform,
  requireModule: async () => auth.garage,
  assertCan: async () => auth.garage,
}));
vi.mock("@bms-carvolf/core/server/rate-limit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@bms-carvolf/core/server/rate-limit")>()),
  limitByUser: async () => ({ allowed: true }),
}));
vi.mock("next/cache", () => ({ cacheLife: () => undefined, cacheTag: () => undefined, updateTag: () => undefined, revalidateTag: () => undefined, revalidatePath: () => undefined }));

type Handler = (request: Request, route: { params: Promise<Record<string, string>> }) => Promise<Response>;
type Answer = { status: number; json: { data?: Record<string, unknown>; error?: { message: string; fieldErrors?: Record<string, string[]> } } };

describe.skipIf(!url)("plan billing cycles (integration)", () => {
  const pool = new Pool({ connectionString: url, max: 1 });
  const db = drizzle(pool, { schema, casing: "snake_case" }) as unknown as Db;
  const stamp = Date.now().toString().slice(-8);
  const adminId = `cyc-admin-${stamp}`;
  const domain = `cyc${stamp}.example.test`;
  let ctx: PlatformContext;
  let garageId = "";
  let stateId = "";
  let createdState = false;
  let small = "";
  let subs: typeof import("@bms-carvolf/core/features/platform/subscriptions");
  let provision: typeof import("@bms-carvolf/core/features/platform/provision");
  const routes = {} as Record<"list" | "create" | "edit" | "search" | "garage" | "garages", Handler>;

  const directory: LoginDirectory = {
    async findByEmail(email) {
      const [u] = await db.select({ id: schema.user.id }).from(schema.user).where(eq(schema.user.email, email));
      return u ? { id: u.id, hasPassword: false } : null;
    },
    async create({ email, name }) {
      const id = `cyc-${randomUUID()}`;
      await db.insert(schema.user).values({ id, email, name });
      return { id };
    },
    async remove(userId) {
      await db.delete(schema.user).where(eq(schema.user.id, userId));
    },
  };

  async function send(handler: Handler, method: string, path: string, body?: unknown, params: Record<string, string> = {}): Promise<Answer> {
    const request = new Request(`http://localhost:3000/api/console/v1${path}`, {
      method,
      headers: { authorization: "Bearer test", "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const res = await handler(request, { params: Promise.resolve(params) });
    return { status: res.status, json: await res.json() };
  }

  /** What the console app sent before it knew billing cycles: every field but billingCycle. */
  const form = (code: string, over: Record<string, unknown> = {}) => ({
    code: `${code}_${stamp}`, name: `Test ${code}`, description: "", priceMonthly: "2999", priceYearly: "2490", maxBranches: "", maxStaff: "",
    maxVehiclesPerMonth: "", trialDays: "14", sortOrder: "5", isPopular: true, isPublic: true, isActive: true, ...over,
  });
  const create = (code: string, over: Record<string, unknown> = {}) => send(routes.create, "POST", "/plans", form(code, over));
  const edit = (id: string, code: string, over: Record<string, unknown> = {}) => send(routes.edit, "PUT", `/plans/${id}`, form(code, over), { id });
  const made = async (code: string, billingCycle: string, over: Record<string, unknown> = {}) => {
    const r = await create(code, { billingCycle, ...over });
    expect(r.status, JSON.stringify(r.json)).toBe(201);
    return r.json.data!.id as string;
  };
  /** A plan from before 24 Dec 2026: sold on both cycles. */
  const older = async (code: string) => (await db.insert(schema.plan).values({ code: `${code}_${stamp}`, name: `Test ${code}`, priceMonthly: 2999_00, priceYearly: 2490_00, isPublic: true }).returning())[0]!.id;
  const row = async (id: string) => (await db.select().from(schema.plan).where(eq(schema.plan.id, id)))[0]!;
  const live = async () =>
    (await db.select().from(schema.garageSubscription).where(and(eq(schema.garageSubscription.garageId, garageId), inArray(schema.garageSubscription.status, ["trialing", "active", "past_due"]))))[0]!;
  const move = (planId: string, cycle: "monthly" | "yearly" | "infinite") => db.transaction((tx) => subs.changePlan(tx, { kind: "platform", ctx }, garageId, planId, cycle));
  const garageCtx = () => auth.garage as Pick<GarageContext, "user" | "garage" | "staff">;
  const ask = (planId: string, cycle: "monthly" | "yearly" | "infinite") => db.transaction((tx) => subs.switchPlanFromGarage(tx, garageCtx(), planId, cycle));
  const newGarage = (planId: string, cycle: string, owner: string, startTrial = false, old: Record<string, unknown> = {}) =>
    provision.createGarage(
      db,
      ctx,
      provisionSchema.parse({
        basic: { name: "Balaji Auto Works", code: "", type: "independent", gstin: "", email: "workshop@example.test", phone: "9829012345", addressLine1: "MI Road", stateId, cityId: "", pincode: "" },
        team: { owner: { name: "Suresh Jain", email: `${owner}@${domain}`, phone: "9829012345" }, members: [] },
        plan: { planId, cycle, startTrial, ...old },
        preferences: { requiresApproval: false },
      }),
      directory,
    );
  const refused = { status: 422, json: { error: { fieldErrors: { billingCycle: [expect.any(String)] } } } };

  beforeAll(async () => {
    process.env.APP_SURFACE = "console";
    process.env.CONSOLE_API_ENABLED = "true";
    subs = await import("@bms-carvolf/core/features/platform/subscriptions");
    provision = await import("@bms-carvolf/core/features/platform/provision");
    const plans = await import("@/app/api/console/v1/plans/route");
    routes.list = plans.GET as Handler;
    routes.create = plans.POST as Handler;
    routes.edit = (await import("@/app/api/console/v1/plans/[id]/route")).PUT as Handler;
    routes.search = (await import("@/app/api/console/v1/plans/subscriptions/search/route")).POST as Handler;
    routes.garage = (await import("@/app/api/console/v1/garages/[id]/route")).GET as Handler;
    routes.garages = (await import("@/app/api/console/v1/garages/search/route")).POST as Handler;

    const user = { id: adminId, name: "CarVolf Admin", email: `${adminId}@example.test` };
    await db.insert(schema.user).values(user);
    ctx = {
      user, mustChangePassword: false, mustSetUpMfa: false, support: false, supportGrant: null, seesAllBranches: false,
      platform: { role: "super_admin", areas: ["garages", "plans"] }, memberships: [], garage: null, staff: null, branches: [], branch: null, access: null,
    } as PlatformContext;
    auth.platform = ctx;

    const [st] = await db.select({ id: schema.state.id }).from(schema.state).limit(1);
    createdState = !st;
    stateId = st?.id ?? (await db.insert(schema.state).values({ name: `Cycle State ${stamp}`, code: "ZX", gstCode: "95" }).returning())[0]!.id;
    small = (await db.insert(schema.plan).values({ code: `small_${stamp}`, name: "Test Free", priceMonthly: 0, priceYearly: 0, isPublic: true }).returning())[0]!.id;
    const r = await newGarage(small, "monthly", "owner");
    if (!r.ok) throw new Error(JSON.stringify(r));
    garageId = r.result.garageId;
    const [owner] = await db.select().from(schema.staff).where(eq(schema.staff.garageId, garageId));
    auth.garage = {
      user: { id: owner!.userId!, name: owner!.name, email: owner!.email! },
      garage: { id: garageId, name: "Balaji Auto Works", code: r.result.code, status: "active" },
      staff: { id: owner!.id, name: owner!.name, roleKey: "garage_admin", roleName: "Garage Admin" },
    };
  });

  beforeEach(async () => {
    await db.delete(schema.garageChangeRequest).where(eq(schema.garageChangeRequest.garageId, garageId));
    const now = await live();
    if (now.planId !== small) await move(small, "monthly");
  });

  afterAll(async () => {
    for (const [k, v] of [["APP_SURFACE", saved.surface], ["CONSOLE_API_ENABLED", saved.flag]] as const) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    const garages = await db.selectDistinct({ id: schema.staff.garageId }).from(schema.staff).where(like(schema.staff.email, `%@${domain}`));
    for (const g of garages) await db.delete(schema.garage).where(eq(schema.garage.id, g.id));
    await db.delete(schema.plan).where(like(schema.plan.code, `%_${stamp}`));
    if (createdState && stateId) await db.delete(schema.state).where(eq(schema.state.id, stateId));
    await db.delete(schema.securityEvent).where(eq(schema.securityEvent.userId, adminId));
    await db.delete(schema.user).where(like(schema.user.email, `%@${domain}`));
    await db.delete(schema.user).where(eq(schema.user.id, adminId));
    await pool.end();
    await (globalThis as { pool?: Pool }).pool?.end();
  });

  it("refuses a new plan without a cycle, saying why in the message, and creates nothing", async () => {
    const omitted = await create("nocycle");
    expect(omitted).toMatchObject(refused);
    // Apps without the field show only the message.
    expect(omitted.json.error!.message).toMatch(/needs a billing cycle/);
    expect(await create("nocycle", { billingCycle: "" })).toMatchObject(refused);
    expect(await create("nocycle", { billingCycle: null })).toMatchObject(refused);
    expect(await create("nocycle", { billingCycle: "weekly" })).toMatchObject(refused);
    expect(await db.select().from(schema.plan).where(eq(schema.plan.code, `nocycle_${stamp}`))).toEqual([]);
  });

  it("creates a plan on one cycle with only that cycle's price, and lists it", async () => {
    const yearly = await made("yr", "yearly");
    const internal = await made("inf", "infinite");
    expect(await row(yearly)).toMatchObject({ billingCycle: "yearly", priceMonthly: null, priceYearly: 2490_00, isPublic: true });
    expect(await row(internal)).toMatchObject({ billingCycle: "infinite", priceMonthly: null, priceYearly: null, trialDays: 0, isPublic: false, isPopular: false });
    const listed = (await send(routes.list, "GET", "/plans")).json.data!.plans as { id: string; billingCycle: string | null }[];
    expect(listed.find((p) => p.id === yearly)?.billingCycle).toBe("yearly");
    expect(listed.find((p) => p.id === internal)?.billingCycle).toBe("infinite");
    expect(listed.find((p) => p.id === small)?.billingCycle).toBeNull();
  });

  it("an edit without a cycle keeps the plan's own", async () => {
    const monthly = await made("keepm", "monthly");
    expect((await edit(monthly, "keepm", { priceMonthly: "3199", priceYearly: "2590" })).status).toBe(200);
    expect(await row(monthly)).toMatchObject({ billingCycle: "monthly", priceMonthly: 3199_00, priceYearly: null });

    const both = await older("keepb");
    expect((await edit(both, "keepb", { priceMonthly: "3199", priceYearly: "2590" })).status).toBe(200);
    expect(await row(both)).toMatchObject({ billingCycle: null, priceMonthly: 3199_00, priceYearly: 2590_00 });
    // A client that sends back the null it was given changes nothing either.
    expect((await edit(both, "keepb", { billingCycle: null, priceMonthly: "3199", priceYearly: "2590" })).status).toBe(200);
    expect((await row(both)).billingCycle).toBeNull();
  });

  it("an edit without a cycle can't price an infinite plan, give it a trial or show it to garages", async () => {
    const internal = await made("keepi", "infinite");
    expect((await edit(internal, "keepi", { name: "Internal Renamed" })).status).toBe(200);
    expect(await row(internal)).toMatchObject({ name: "Internal Renamed", billingCycle: "infinite", priceMonthly: null, priceYearly: null, trialDays: 0, isPublic: false, isPopular: false });
  });

  it("can't drop a cycle a garage is on without confirming or has asked for, or go back to both", async () => {
    const id = await older("drop");
    await move(id, "yearly");
    expect(await edit(id, "drop", { billingCycle: "monthly" })).toMatchObject({ status: 422, json: { error: { fieldErrors: { moveGarages: ["Balaji Auto Works"] } } } });
    expect((await row(id)).billingCycle).toBeNull();
    expect((await live()).cycle).toBe("yearly");
    await move(small, "monthly");
    expect((await ask(id, "monthly")).kind).toBe("requested");
    expect(await edit(id, "drop", { billingCycle: "yearly" })).toMatchObject(refused);
    expect((await row(id)).billingCycle).toBeNull();
    await db.delete(schema.garageChangeRequest).where(eq(schema.garageChangeRequest.garageId, garageId));
    expect((await edit(id, "drop", { billingCycle: "yearly" })).status).toBe(200);
    expect(await row(id)).toMatchObject({ billingCycle: "yearly", priceMonthly: null });
    expect(await edit(id, "drop", { billingCycle: "" })).toMatchObject(refused);
  });

  it("moves garages to the plan's new cycle once confirmed", async () => {
    const id = await older("moves");
    await move(id, "monthly");
    const ends = new Date(Date.now() + 5 * 864e5);
    await db.update(schema.garageSubscription).set({ status: "trialing", trialEndsAt: ends, currentPeriodEnd: ends }).where(eq(schema.garageSubscription.id, (await live()).id));

    // A waiting request refuses even a confirmed move.
    await ask(id, "yearly");
    expect(await edit(id, "moves", { billingCycle: "infinite", moveGarages: true })).toMatchObject(refused);
    await db.delete(schema.garageChangeRequest).where(eq(schema.garageChangeRequest.garageId, garageId));

    // Monthly to yearly keeps the trial and its end date.
    expect((await edit(id, "moves", { billingCycle: "yearly", moveGarages: true })).status).toBe(200);
    expect(await live()).toMatchObject({ planId: id, cycle: "yearly", status: "trialing", price: 2490_00 * 12, trialEndsAt: ends, currentPeriodEnd: ends });

    // Infinite: free, no trial, no end.
    expect((await edit(id, "moves", { billingCycle: "infinite", moveGarages: true })).status).toBe(200);
    expect(await live()).toMatchObject({ planId: id, cycle: "infinite", status: "active", price: 0, trialEndsAt: null, currentPeriodEnd: new Date("9999-12-31T00:00:00Z") });

    // Back to a paid cycle starts a period now.
    expect((await edit(id, "moves", { billingCycle: "monthly", moveGarages: true })).status).toBe(200);
    const paid = await live();
    expect(paid).toMatchObject({ cycle: "monthly", status: "active", price: 2999_00 });
    expect(paid.currentPeriodEnd.getTime()).toBeLessThan(Date.now() + 32 * 864e5);
  });

  it("refuses a cycle the plan isn't sold on, from the console, the garage and a new garage", async () => {
    const id = await made("only", "yearly");
    const message = /is billed yearly only/;
    await expect(move(id, "monthly")).rejects.toThrow(message);
    await expect(ask(id, "monthly")).rejects.toThrow(message);
    expect((await live()).planId).toBe(small);
    expect(await newGarage(id, "monthly", "refused")).toMatchObject({ ok: false, fieldErrors: { "plan.planId": [expect.stringMatching(message)] } });
    expect((await ask(id, "yearly")).kind).toBe("requested");
  });

  it("never offers an infinite plan to garages", async () => {
    const internal = await made("hide", "infinite");
    const shown = await made("show", "monthly");
    const { getSubscriptionOverview } = await import("@bms-carvolf/core/features/subscription/queries");
    const { switchPlan } = await import("@bms-carvolf/core/features/subscription/actions");
    const offered = (await getSubscriptionOverview()).plans;
    expect(offered.find((p) => p.id === shown)).toMatchObject({ billingCycle: "monthly" });
    expect(offered.map((p) => p.id)).not.toContain(internal);
    await expect(ask(internal, "infinite")).rejects.toThrow(/no longer available/);
    for (const cycle of ["infinite", "monthly"]) expect((await switchPlan({ planId: internal, cycle } as never)).ok).toBe(false);
    expect((await live()).planId).toBe(small);
  });

  it("puts a garage on an infinite plan from the console with no price, trial or end, and shows it in every answer", async () => {
    const internal = await made("own", "infinite");
    await expect(move(internal, "monthly")).rejects.toThrow(/is an infinite plan/);
    // A running trial isn't carried over.
    const ends = new Date(Date.now() + 3 * 864e5);
    await db.update(schema.garageSubscription).set({ status: "trialing", trialEndsAt: ends, currentPeriodEnd: ends }).where(eq(schema.garageSubscription.id, (await live()).id));
    expect((await move(internal, "infinite")).status).toBe("active");
    expect(await live()).toMatchObject({ planId: internal, cycle: "infinite", price: 0, trialEndsAt: null, currentPeriodEnd: new Date("9999-12-31T00:00:00Z") });

    const found = await send(routes.search, "POST", "/plans/subscriptions/search", { cycle: "infinite", planId: internal });
    expect(found.json.data!.items).toMatchObject([{ garage: { id: garageId }, cycle: "infinite", mrr: 0, periodEnd: "9999-12-31T00:00:00.000Z", trialEndsAt: null, lapsed: false }]);
    expect((await send(routes.garage, "GET", `/garages/${garageId}`, undefined, { id: garageId })).json.data!.plan).toMatchObject({ id: internal, cycle: "infinite" });
    expect((await send(routes.garages, "POST", "/garages/search", { planId: internal })).json.data!.items).toMatchObject([{ id: garageId, cycle: "infinite" }]);

    // Leaving it is CarVolf's call, even for a free plan.
    expect((await ask(small, "monthly")).kind).toBe("requested");
    expect((await live()).planId).toBe(internal);
  });

  it("lists infinite plans last everywhere, whatever their display order", async () => {
    const paid = await made("lastp", "monthly", { sortOrder: "50" });
    const internal = await made("lasti", "infinite", { sortOrder: "0" });
    // Same display order as the paid plan: the name decides.
    const twin = await made("lasta", "monthly", { sortOrder: "50", name: "A Test plan" });
    const { plansForConsole, garageFilterOptions } = await import("@bms-carvolf/core/features/platform/garages/queries");
    const { planAccessData } = await import("@bms-carvolf/core/features/platform/plans/queries");
    const { planOverview } = await import("@bms-carvolf/core/features/platform/overview/queries");
    const lists: Record<string, { id: string }[]> = {
      "GET /plans": (await send(routes.list, "GET", "/plans")).json.data!.plans as { id: string }[],
      pickers: await plansForConsole(),
      filters: (await garageFilterOptions()).plans,
      access: (await planAccessData()).plans,
    };
    for (const [name, list] of Object.entries(lists)) {
      expect(list.map((p) => p.id).filter((id) => [paid, internal, twin].includes(id)), name).toEqual([twin, paid, internal]);
    }

    // Garages never see an infinite plan; theirs follow display order, then name.
    const { getSubscriptionOverview } = await import("@bms-carvolf/core/features/subscription/queries");
    expect((await getSubscriptionOverview()).plans.map((p) => p.id).filter((id) => [paid, internal, twin].includes(id))).toEqual([twin, paid]);

    // The overview's split counts live subscriptions, so each plan needs a garage.
    await move(internal, "infinite");
    for (const [id, owner] of [[paid, "split1"], [twin, "split2"]] as const) expect((await newGarage(id, "monthly", owner)).ok).toBe(true);
    const codes = (await planOverview()).byPlan.map((p) => p.code).filter((c) => /^last[pia]_/.test(c));
    expect(codes).toEqual([`lasta_${stamp}`, `lastp_${stamp}`, `lasti_${stamp}`]);
  });

  it("gives a new garage no services and adds none on a plan change, ignoring the old service choices", async () => {
    const [category] = await db.insert(schema.serviceCategory).values({ name: `Cycle Services ${stamp}` }).returning();
    const [master] = await db.insert(schema.serviceMaster).values({ categoryId: category!.id, name: "Oil Change", defaultPrice: 499_00, defaultMinutes: 60 }).returning();
    try {
      // The parts of the form older clients still send.
      const r = await newGarage(small, "monthly", "noservices", false, { serviceIds: [master!.id], categoryIds: [category!.id] });
      if (!r.ok) throw new Error(JSON.stringify(r));
      const services = () => db.$count(schema.garageService, eq(schema.garageService.garageId, r.result.garageId));
      expect(await services()).toBe(0);
      const other = await made("nosvc", "monthly");
      await db.transaction((tx) => subs.changePlan(tx, { kind: "platform", ctx }, r.result.garageId, other, "monthly"));
      expect(await services()).toBe(0);
    } finally {
      await db.delete(schema.serviceMaster).where(eq(schema.serviceMaster.id, master!.id));
      await db.delete(schema.serviceCategory).where(eq(schema.serviceCategory.id, category!.id));
    }
  });

  it("starts a new garage on an infinite plan without a trial, whatever the plan row says", async () => {
    const internal = await made("start", "infinite");
    await db.update(schema.plan).set({ trialDays: 14 }).where(eq(schema.plan.id, internal));
    const r = await newGarage(internal, "infinite", "internal", true);
    if (!r.ok) throw new Error(JSON.stringify(r));
    const [sub] = await db.select().from(schema.garageSubscription).where(eq(schema.garageSubscription.garageId, r.result.garageId));
    expect(sub).toMatchObject({ cycle: "infinite", status: "active", price: 0, trialEndsAt: null, currentPeriodEnd: new Date("9999-12-31T00:00:00Z") });
  });
});
