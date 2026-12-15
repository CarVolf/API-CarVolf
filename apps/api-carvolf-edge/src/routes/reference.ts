import { Hono } from "hono";
import { and, asc, eq, isNull } from "drizzle-orm";
import { ALWAYS_ON, CURRENT_RELEASE, MODULES, type ModuleKey } from "@bms-carvolf/config/modules";
import { db } from "../db/client";
import { plan, planModule, state } from "../db/schema";
import type { Env } from "../env";

/*
 * Public platform reference data: no login, no garage data. Read only. Anything that belongs to a
 * garage (customers, job cards, stock) needs auth and garageId scoping first and never goes here.
 */
export const reference = new Hono<{ Bindings: Env }>();

/** GET /api/v1/states: every state and union territory, by name. gstCode decides CGST+SGST vs IGST. */
reference.get("/states", async (c) => {
  const items = await db(c.env.DB)
    .select({ id: state.id, name: state.name, code: state.code, gstCode: state.gstCode, isUnionTerritory: state.isUnionTerritory })
    .from(state)
    .orderBy(asc(state.name));
  return c.json({ data: { items } });
});

/** Modules a plan lists, as the garage Subscription screen shows them (released, not always-on). */
const SHOWN_MODULES = MODULES.filter((m) => m.release <= CURRENT_RELEASE && !ALWAYS_ON.includes(m.key));

/**
 * GET /api/v1/plans: the plans a garage can choose, as its Subscription screen lists them: active,
 * public and not archived, in display order. Prices are paise; null means "contact sales". Limits
 * of null mean unlimited. Internal fields (usage, flags) stay in the console API.
 */
reference.get("/plans", async (c) => {
  const d = db(c.env.DB);
  const [plans, modules] = await Promise.all([
    d
      .select({
        id: plan.id,
        code: plan.code,
        name: plan.name,
        description: plan.description,
        priceMonthly: plan.priceMonthly,
        priceYearly: plan.priceYearly,
        maxBranches: plan.maxBranches,
        maxStaff: plan.maxStaff,
        maxVehiclesPerMonth: plan.maxVehiclesPerMonth,
        trialDays: plan.trialDays,
        isPopular: plan.isPopular,
      })
      .from(plan)
      .where(and(eq(plan.isActive, true), eq(plan.isPublic, true), isNull(plan.archivedAt)))
      .orderBy(asc(plan.sortOrder)),
    d.select({ planId: planModule.planId, key: planModule.moduleKey }).from(planModule),
  ]);
  const items = plans.map((p) => {
    const keys = new Set(modules.filter((m) => m.planId === p.id).map((m) => m.key as ModuleKey));
    return { ...p, modules: SHOWN_MODULES.filter((m) => keys.has(m.key)).map((m) => ({ key: m.key, label: m.label })) };
  });
  return c.json({ data: { items } });
});
