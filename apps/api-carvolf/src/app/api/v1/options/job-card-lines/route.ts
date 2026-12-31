import { apiRoute, ApiError, ok } from "@bms-carvolf/core/server/api/handler";
import { assertCan } from "@bms-carvolf/core/server/auth/session";
import { idFromPath } from "@bms-carvolf/core/features/job-sheets/api";
import { lineOptions, vehicleCar } from "@bms-carvolf/core/features/job-sheets/api-options";
import { getJobSheet } from "@bms-carvolf/core/features/job-sheets/queries";

/**
 * GET /api/v1/options/job-card-lines?jobCardId=&all=  (adding lines to a job card: job_sheets/edit)
 * GET /api/v1/options/job-card-lines?vehicleId=&all=  (Create Job Card: job_sheets/create)
 * The services, parts (with available stock), charge kinds and GST rates the line picker offers:
 * at the job card's branch and cut to the parts that fit its car, or at the chosen branch and the
 * given vehicle's car for Create Job Card. The car is placed by its variant, else by its make and
 * model; parts fit by model, or by make when only the make is known, plus universal parts. A car
 * whose make isn't in the Vehicle Master gets universal parts only.
 * all=1 returns every part (Show All Parts); `filteredByVehicle` says whether the list was cut.
 * Each part carries `fits` (the cars it fits, as text) and `fitsVehicle`. Prices in paise before
 * GST, taxRate in basis points. Services are priced for the car's size (`carSize`; `suggested` while
 * it comes from the Vehicle Master); `pricedBySize` says whether any service has such prices.
 */
export const GET = apiRoute(async (request) => {
  const url = new URL(request.url);
  const jobCardId = url.searchParams.get("jobCardId");
  const showAll = url.searchParams.get("all") === "1";
  if (jobCardId !== null) {
    const ctx = await assertCan("job_sheets", "edit");
    const sheet = await getJobSheet(idFromPath(jobCardId));
    if (!sheet) throw new ApiError(404, "not_found", "This job card no longer exists.");
    const car = await vehicleCar(ctx.garage.id, sheet.job.vehicle.id);
    return ok({ jobCard: { id: sheet.wo.id, number: sheet.wo.number }, ...(await lineOptions(ctx, sheet.job.branchId, car, showAll, sheet.job.vehicle.id)) });
  }
  const ctx = await assertCan("job_sheets", "create");
  const vehicleId = url.searchParams.get("vehicleId");
  const id = vehicleId ? idFromPath(vehicleId, "This vehicle is no longer in your garage.") : null;
  const car = id ? await vehicleCar(ctx.garage.id, id) : null;
  return ok(await lineOptions(ctx, ctx.branch.id, car, showAll, id));
});
