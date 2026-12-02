import "server-only";
import { and, asc, count, desc, eq, inArray, isNull } from "drizzle-orm";
import { db } from "@/server/db";
import { bay, branch, city, garageSubscription, plan, state } from "@bms-carvolf/database/schema";
import { inGarage, liveInGarage } from "@bms-carvolf/database/scope";
import { requireModule } from "@/server/auth/session";
import { pendingChanges } from "@/features/settings/change-requests";
import { parseBranchDetails } from "./schemas";

const LIVE_SUBSCRIPTION = ["trialing", "active", "past_due"] as const;

/** The live plan's branch allowance. null max = unlimited; no live subscription = 1. */
export async function branchAllowance(garageId: string) {
  const [[sub], [{ n }]] = await Promise.all([
    db
      .select({ planName: plan.name, maxBranches: plan.maxBranches })
      .from(garageSubscription)
      .innerJoin(plan, eq(garageSubscription.planId, plan.id))
      .where(and(eq(garageSubscription.garageId, garageId), inArray(garageSubscription.status, [...LIVE_SUBSCRIPTION])))
      .orderBy(desc(garageSubscription.currentPeriodEnd))
      .limit(1),
    db.select({ n: count() }).from(branch).where(liveInGarage(branch, garageId)),
  ]);
  const max = sub ? sub.maxBranches : 1;
  return { planName: sub?.planName ?? null, max, used: n, canAdd: max === null || n < max };
}

export async function listBranches() {
  const ctx = await requireModule("branches");
  const g = ctx.garage.id;
  const bays = db
    .select({ branchId: bay.branchId, n: count().as("n") })
    .from(bay)
    .where(and(eq(bay.garageId, g), eq(bay.isActive, true)))
    .groupBy(bay.branchId)
    .as("b");
  const [rows, allowance] = await Promise.all([
    db
      .select({
        id: branch.id,
        name: branch.name,
        code: branch.code,
        type: branch.type,
        isPrimary: branch.isPrimary,
        phone: branch.phone,
        status: branch.status,
        city: city.name,
        state: state.name,
        bays: bays.n,
      })
      .from(branch)
      .leftJoin(city, eq(branch.cityId, city.id))
      .leftJoin(state, eq(branch.stateId, state.id))
      .leftJoin(bays, eq(bays.branchId, branch.id))
      .where(liveInGarage(branch, g))
      .orderBy(desc(branch.isPrimary), asc(branch.name)),
    branchAllowance(g),
  ]);
  return { ctx, rows: rows.map((r) => ({ ...r, bays: Number(r.bays ?? 0) })), allowance };
}

export async function getBranch(id: string) {
  const ctx = await requireModule("branches");
  const g = ctx.garage.id;
  const [row] = await db
    .select({ branch, cityName: city.name, stateName: state.name })
    .from(branch)
    .leftJoin(city, eq(branch.cityId, city.id))
    .leftJoin(state, eq(branch.stateId, state.id))
    .where(liveInGarage(branch, g, eq(branch.id, id)));
  if (!row) return null;
  const [bays, pending] = await Promise.all([
    db
      .select({ id: bay.id, name: bay.name, type: bay.type, isActive: bay.isActive, sortOrder: bay.sortOrder })
      .from(bay)
      .where(inGarage(bay, g, eq(bay.branchId, id)))
      .orderBy(asc(bay.sortOrder), asc(bay.name)),
    pendingChanges(g, "branch", [id]),
  ]);
  return { ctx, ...row, details: parseBranchDetails(row.branch.details), bays, pending: pending[id] ?? {} };
}

export type BranchData = NonNullable<Awaited<ReturnType<typeof getBranch>>>;

/** Used by actions: is this branch live in the garage? */
export async function findBranch(garageId: string, id: string) {
  const [row] = await db.select().from(branch).where(and(eq(branch.garageId, garageId), eq(branch.id, id), isNull(branch.deletedAt)));
  return row ?? null;
}
