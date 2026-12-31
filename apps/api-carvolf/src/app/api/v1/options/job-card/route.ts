import { apiRoute, ok } from "@bms-carvolf/core/server/api/handler";
import { assertCan } from "@bms-carvolf/core/server/auth/session";
import { jobProducts, productLabel } from "@bms-carvolf/config/products";
import { FUEL_LEVELS, JOB_SOURCES } from "@bms-carvolf/core/config/checklists";
import { staffOptions } from "@bms-carvolf/core/features/inspections/queries";

/**
 * GET /api/v1/options/job-card: what Create Job Card offers: visit sources and the garage's active
 * staff for advisor and engineer, with the signed-in person as the default advisor. productLines: the
 * lines a job at the chosen branch can be for; ask for one only when there are two or more, and send
 * it as productKey. defaultProductKey is the line a job gets when none is sent. fuelLevels stays in the
 * answer for older app builds only: fuel level is no longer recorded, and a sent fuelIn is ignored.
 */
export const GET = apiRoute(async () => {
  const ctx = await assertCan("job_sheets", "create");
  const staff = await staffOptions(ctx.garage.id);
  const entries = (o: Record<string, string>) => Object.entries(o).map(([key, label]) => ({ key, label }));
  const lines = jobProducts(ctx.branchProducts ?? []);
  return ok({
    sources: entries(JOB_SOURCES),
    fuelLevels: entries(FUEL_LEVELS),
    staff,
    defaultAdvisorId: ctx.staff && staff.some((s) => s.id === ctx.staff!.id) ? ctx.staff.id : null,
    productLines: lines.map((key) => ({ key, label: productLabel(key) })),
    defaultProductKey: lines[0] ?? null,
  });
});
