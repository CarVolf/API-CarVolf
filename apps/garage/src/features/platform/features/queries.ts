import "server-only";
import { and, asc, count, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "@/server/db";
import { garage, garageModuleOverride, garageSubscription, plan, planModule, user } from "@/server/db/schema";
import type { DbOrTx } from "@/server/db/types";
import { enabledModules } from "@/lib/access";
import { MODULES, isModuleKey, type ModuleKey } from "@/config/modules";
import type { FeatureRow } from "./schemas";

const LIVE_SUBSCRIPTION = ["trialing", "active", "past_due"] as const;

export type FeatureGarage = { id: string; name: string; code: string; status: string; planName: string | null; overrides: number };

/** Every garage with its live plan and how many overrides it has. */
export async function listFeatureGarages(conn: DbOrTx = db): Promise<FeatureGarage[]> {
  // tenant-scope: console lists override counts for every garage
  const overrides = conn
    .select({ garageId: garageModuleOverride.garageId, n: count().as("n") })
    .from(garageModuleOverride)
    .groupBy(garageModuleOverride.garageId)
    .as("overrides");
  const rows = await conn
    .select({ id: garage.id, name: garage.name, code: garage.code, status: garage.status, planName: plan.name, overrides: sql<number>`coalesce(${overrides.n}, 0)::int` })
    .from(garage)
    .leftJoin(garageSubscription, and(eq(garageSubscription.garageId, garage.id), inArray(garageSubscription.status, [...LIVE_SUBSCRIPTION])))
    .leftJoin(plan, eq(plan.id, garageSubscription.planId))
    .leftJoin(overrides, eq(overrides.garageId, garage.id))
    .where(isNull(garage.deletedAt))
    .orderBy(asc(garage.name));
  return rows;
}

/** All Garages: per module, how many garages have it forced on and forced off. */
export async function overrideSummary(conn: DbOrTx = db): Promise<Record<string, { on: number; off: number }>> {
  const rows = await conn
    .select({ moduleKey: garageModuleOverride.moduleKey, enabled: garageModuleOverride.enabled, n: count() })
    .from(garageModuleOverride)
    .innerJoin(garage, and(eq(garage.id, garageModuleOverride.garageId), isNull(garage.deletedAt)))
    .groupBy(garageModuleOverride.moduleKey, garageModuleOverride.enabled);
  const out: Record<string, { on: number; off: number }> = {};
  for (const r of rows) {
    const slot = (out[r.moduleKey] ??= { on: 0, off: 0 });
    if (r.enabled) slot.on = r.n;
    else slot.off = r.n;
  }
  return out;
}

export type GarageFeatures = {
  garage: { id: string; name: string; code: string; status: string };
  plan: { id: string; name: string } | null;
  rows: FeatureRow[];
  enabled: ModuleKey[];
};

/** One garage: plan default, override and effective state for every module. */
export async function garageFeatures(garageId: string, conn: DbOrTx = db): Promise<GarageFeatures | null> {
  const [g] = await conn
    .select({ id: garage.id, name: garage.name, code: garage.code, status: garage.status, planId: plan.id, planName: plan.name })
    .from(garage)
    .leftJoin(garageSubscription, and(eq(garageSubscription.garageId, garage.id), inArray(garageSubscription.status, [...LIVE_SUBSCRIPTION])))
    .leftJoin(plan, eq(plan.id, garageSubscription.planId))
    .where(and(eq(garage.id, garageId), isNull(garage.deletedAt)));
  if (!g) return null;
  const [planKeys, overrides] = await Promise.all([
    g.planId ? conn.select({ key: planModule.moduleKey }).from(planModule).where(eq(planModule.planId, g.planId)) : Promise.resolve([]),
    conn
      .select({
        moduleKey: garageModuleOverride.moduleKey,
        enabled: garageModuleOverride.enabled,
        reason: garageModuleOverride.reason,
        updatedAt: garageModuleOverride.updatedAt,
        updatedBy: user.name,
      })
      .from(garageModuleOverride)
      .leftJoin(user, eq(user.id, garageModuleOverride.updatedBy))
      .where(eq(garageModuleOverride.garageId, garageId)),
  ]);
  const planSet = new Set(planKeys.map((r) => r.key));
  const enabled = enabledModules([...planSet], overrides);
  const enabledSet = new Set(enabled);
  const byKey = new Map(overrides.filter((o) => isModuleKey(o.moduleKey)).map((o) => [o.moduleKey, o]));
  const rows: FeatureRow[] = MODULES.map((m) => {
    const alwaysOn = "alwaysOn" in m && Boolean(m.alwaysOn);
    const o = byKey.get(m.key);
    return {
      key: m.key,
      label: m.label,
      release: m.release,
      alwaysOn,
      planDefault: alwaysOn || planSet.has(m.key),
      override: o && !alwaysOn ? { enabled: o.enabled, reason: o.reason, updatedBy: o.updatedBy, updatedAt: o.updatedAt } : null,
      effective: enabledSet.has(m.key),
    };
  });
  return { garage: { id: g.id, name: g.name, code: g.code, status: g.status }, plan: g.planId ? { id: g.planId, name: g.planName! } : null, rows, enabled };
}
