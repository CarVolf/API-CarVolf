import "server-only";
import { connection } from "next/server";
import { and, count, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { db } from "@/server/db";
import { branch, city, customer, garage, garageSubscription, invoice, job, plan, staff, state, vehicle, workOrder, workOrderLine } from "@bms-carvolf/database/schema";
import { liveInGarage } from "@bms-carvolf/database/scope";
import { requireModule } from "@/server/auth/session";
import { pendingChanges } from "@/features/settings/change-requests";
import { parseGarageProfile } from "./schemas";
import { maskAccountNumber, parseBranchDetails } from "@/features/branches/schemas";
import { garageRatingStats } from "@/features/ratings/service";

/** Bank details for display only: the account number never leaves the server unmasked. */
function paymentsOf(details: unknown) {
  const d = parseBranchDetails(details);
  return { bank: { ...d.bank, accountNumber: d.bank.accountNumber ? maskAccountNumber(d.bank.accountNumber) : undefined }, methods: d.paymentMethods };
}

const LIVE_SUBSCRIPTION = ["trialing", "active", "past_due"] as const;

export async function getGarageProfile() {
  const ctx = await requireModule("garage_profile");
  const g = ctx.garage.id;
  await connection(); // the page shows days left on the plan: render at request time
  const [[row], [subscription], [branches], [activeStaff], [customers], [primary], pending, [vehicles], [jobCards]] = await Promise.all([
    db.select().from(garage).where(eq(garage.id, g)),
    db
      .select({
        planName: plan.name,
        cycle: garageSubscription.cycle,
        status: garageSubscription.status,
        trialEndsAt: garageSubscription.trialEndsAt,
        currentPeriodEnd: garageSubscription.currentPeriodEnd,
      })
      .from(garageSubscription)
      .innerJoin(plan, eq(garageSubscription.planId, plan.id))
      .where(and(eq(garageSubscription.garageId, g), inArray(garageSubscription.status, [...LIVE_SUBSCRIPTION])))
      .orderBy(desc(garageSubscription.currentPeriodEnd))
      .limit(1),
    db.select({ n: count() }).from(branch).where(liveInGarage(branch, g)),
    db.select({ n: count() }).from(staff).where(liveInGarage(staff, g, eq(staff.status, "active"))),
    db.select({ n: count() }).from(customer).where(liveInGarage(customer, g)),
    db
      .select({
        id: branch.id,
        name: branch.name,
        addressLine1: branch.addressLine1,
        addressLine2: branch.addressLine2,
        pincode: branch.pincode,
        cityName: city.name,
        stateName: state.name,
        upiId: branch.upiId,
        details: branch.details,
      })
      .from(branch)
      .leftJoin(city, eq(branch.cityId, city.id))
      .leftJoin(state, eq(branch.stateId, state.id))
      .where(liveInGarage(branch, g, eq(branch.isPrimary, true)))
      .limit(1),
    pendingChanges(g, "garage", [g]),
    db.select({ n: count() }).from(vehicle).where(liveInGarage(vehicle, g)),
    db.select({ n: count() }).from(workOrder).where(eq(workOrder.garageId, g)),
  ]);

  return {
    ctx,
    garage: row!,
    profile: parseGarageProfile(row!.profile),
    subscription: subscription ?? null,
    counts: { branches: branches!.n, activeStaff: activeStaff!.n, customers: customers!.n, vehicles: vehicles!.n, jobCards: jobCards!.n },
    primaryBranch: primary ? { ...primary, details: undefined, payments: paymentsOf(primary.details) } : null,
    pending: pending[g] ?? {},
  };
}

export const STAT_RANGES = { "7d": { label: "Last 7 Days", days: 7 }, "30d": { label: "Last 30 Days", days: 30 }, "90d": { label: "Last 90 Days", days: 90 }, all: { label: "All Time", days: null } } as const;
export type StatRange = keyof typeof STAT_RANGES;
export const isStatRange = (v: unknown): v is StatRange => typeof v === "string" && v in STAT_RANGES;

/**
 * Garage Stats on the profile: services done on job cards, customers whose visit was delivered,
 * issued invoice value, and the average garage rating customers gave, over the chosen range.
 */
export async function garageStats(range: StatRange) {
  const ctx = await requireModule("garage_profile");
  const g = ctx.garage.id;
  await connection();
  const days = STAT_RANGES[range].days;
  const since = days ? new Date(Date.now() - days * 864e5) : null;
  const [[services], [customers], [revenue], rating] = await Promise.all([
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(workOrderLine)
      .innerJoin(workOrder, eq(workOrder.id, workOrderLine.workOrderId))
      .where(and(eq(workOrder.garageId, g), eq(workOrderLine.kind, "service"), since ? gte(workOrder.createdAt, since) : undefined)),
    db
      .select({ n: sql<number>`count(distinct ${job.customerId})::int` })
      .from(job)
      .where(and(eq(job.garageId, g), eq(job.stage, "delivered"), since ? gte(job.closedAt, since) : undefined)),
    db
      .select({ paise: sql<number>`coalesce(sum(${invoice.total}), 0)::bigint` })
      .from(invoice)
      .where(and(eq(invoice.garageId, g), eq(invoice.status, "issued"), since ? gte(invoice.issuedAt, since) : undefined)),
    garageRatingStats(g, since),
  ]);
  return { services: services!.n, customers: customers!.n, revenuePaise: Number(revenue!.paise), rating };
}
