import { consoleRoute } from "@bms-carvolf/core/server/api/console-handler";
import { ok } from "@bms-carvolf/core/server/api/handler";
import { listAddons, listPlans, subscriptionTotals } from "@bms-carvolf/core/features/platform/plans/queries";

/**
 * GET /api/console/v1/plans: the plans and add-ons garages can be on, with live usage, and the subscription
 * totals, as the web's Plans pages show them. Prices are in paise; null means "contact sales" (plans) or unlimited
 * (limits). Read only.
 */
export const GET = consoleRoute({ area: "plans" }, async () => {
  const [plans, addons, totals] = await Promise.all([listPlans(), listAddons(), subscriptionTotals()]);
  return ok({
    plans: plans.map((p) => ({
      id: p.id,
      code: p.code,
      name: p.name,
      description: p.description,
      priceMonthly: p.priceMonthly,
      priceYearly: p.priceYearly,
      maxBranches: p.maxBranches,
      maxStaff: p.maxStaff,
      maxVehiclesPerMonth: p.maxVehiclesPerMonth,
      trialDays: p.trialDays,
      isPopular: p.isPopular,
      isPublic: p.isPublic,
      isActive: p.isActive,
      liveGarages: p.liveGarages,
    })),
    addons: addons.map((a) => ({ id: a.id, code: a.code, name: a.name, unit: a.unit, price: a.price, isActive: a.isActive, garages: a.garages })),
    totals,
  });
});
