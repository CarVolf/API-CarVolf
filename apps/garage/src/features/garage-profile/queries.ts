import "server-only";
import { connection } from "next/server";
import { and, count, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/server/db";
import { branch, city, customer, garage, garageSubscription, plan, staff, state, vehicle, workOrder } from "@/server/db/schema";
import { liveInGarage } from "@/server/db/scope";
import { requireModule } from "@/server/auth/session";
import { pendingChanges } from "@/features/settings/change-requests";
import { parseGarageProfile } from "./schemas";
import { maskAccountNumber, parseBranchDetails } from "@/features/branches/schemas";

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
