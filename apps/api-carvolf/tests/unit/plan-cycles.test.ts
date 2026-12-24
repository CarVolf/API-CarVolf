import { describe, expect, it } from "vitest";
import { validateRequestedValue } from "@bms-carvolf/core/features/platform/approvals/schemas";
import { normalisePlanCycle, parseSubscriptionFilters, planFormSchema, subscriptionMrr, type PlanInput } from "@bms-carvolf/core/features/platform/plans/schemas";
import { classifySwitch, cycleFor, cycleRefusal, monthlyEquivalent, neverEnds, offersCycle, periodEnd, periodPrice, planCycles } from "@bms-carvolf/core/features/subscription/rules";
import { switchPlanSchema } from "@bms-carvolf/core/features/subscription/schemas";

const free = { priceMonthly: 0, priceYearly: 0 };
const none = { priceMonthly: null, priceYearly: null };

describe("billing cycle rules", () => {
  it("offers one cycle on a monthly or yearly plan and both on an older plan", () => {
    expect(planCycles({ billingCycle: "yearly" })).toEqual(["yearly"]);
    expect(planCycles({ billingCycle: null })).toEqual(["monthly", "yearly"]);
    expect(offersCycle({ billingCycle: "monthly" }, "yearly")).toBe(false);
    expect(offersCycle({ billingCycle: null }, "infinite")).toBe(false);
    expect(cycleFor({ billingCycle: "yearly" }, "monthly")).toBe("yearly");
    expect(cycleFor({ billingCycle: null }, "yearly")).toBe("yearly");
    expect(cycleRefusal("Growth", { billingCycle: "yearly" })).toMatch(/^Growth is billed yearly only/);
    expect(cycleRefusal("Growth", { billingCycle: null })).toMatch(/^Growth is billed monthly or yearly only/);
    expect(cycleRefusal("Internal", { billingCycle: "infinite" })).toMatch(/is an infinite plan/);
  });

  it("makes an infinite plan free, without an end, and left only through CarVolf", () => {
    expect(monthlyEquivalent(none, "infinite")).toBe(0);
    expect(periodPrice(none, "infinite")).toBe(0);
    expect(periodEnd(new Date(), "infinite").toISOString()).toBe("9999-12-31T00:00:00.000Z");
    expect(neverEnds(periodEnd(new Date(), "infinite"))).toBe(true);
    expect(neverEnds(periodEnd(new Date(), "yearly"))).toBe(false);
    expect(classifySwitch({ planId: "internal", cycle: "infinite", prices: none }, { planId: "free", prices: free }, "monthly")).toBe("request");
  });

  it("counts an infinite subscription as no revenue, and can filter by it", () => {
    expect(subscriptionMrr({ status: "active", cycle: "infinite", price: null }, none)).toBe(0);
    expect(parseSubscriptionFilters({ cycle: "infinite" }).cycle).toBe("infinite");
  });

  it("never lets a garage ask for infinite", () => {
    const planId = "0190a0a0-0000-7000-8000-000000000001";
    expect(switchPlanSchema.safeParse({ planId, cycle: "infinite" }).success).toBe(false);
    expect(validateRequestedValue("subscription", "plan", { planId, cycle: "infinite" }).ok).toBe(false);
    expect(validateRequestedValue("subscription", "plan", { planId, cycle: "yearly" }).ok).toBe(true);
  });
});

describe("plan form billing cycle", () => {
  const form = (over: Partial<PlanInput> = {}): PlanInput => ({
    code: "growth", name: "Growth", description: "", priceMonthly: "2999", priceYearly: "2490.50", maxBranches: "", maxStaff: "15",
    maxVehiclesPerMonth: "", trialDays: "14", sortOrder: "2", isPopular: true, isPublic: true, isActive: true, ...over,
  });
  const cycleOf = (over: Partial<PlanInput>) => planFormSchema.parse(form(over)).billingCycle;

  it("tells a left-out cycle from both cycles", () => {
    expect(cycleOf({})).toBeUndefined();
    expect(cycleOf({ billingCycle: "" })).toBeNull();
    expect(cycleOf({ billingCycle: null })).toBeNull();
    expect(cycleOf({ billingCycle: "infinite" })).toBe("infinite");
    expect(planFormSchema.safeParse(form({ billingCycle: "weekly" as never })).success).toBe(false);
  });

  it("keeps only the price of the cycle the plan is sold on", () => {
    const saved = (billingCycle: "monthly" | "yearly" | "infinite" | null) => normalisePlanCycle({ ...planFormSchema.parse(form()), billingCycle });
    expect(saved("monthly")).toMatchObject({ priceMonthly: 2999_00, priceYearly: null, isPublic: true });
    expect(saved("yearly")).toMatchObject({ priceMonthly: null, priceYearly: 2490_50 });
    expect(saved(null)).toMatchObject({ billingCycle: null, priceMonthly: 2999_00, priceYearly: 2490_50 });
    expect(saved("infinite")).toMatchObject({ billingCycle: "infinite", priceMonthly: null, priceYearly: null, trialDays: 0, isPublic: false, isPopular: false });
  });
});
