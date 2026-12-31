import { getInventorySettings } from "@bms-carvolf/core/features/settings/settings-store";
import { apiRoute, ApiError, ok } from "@bms-carvolf/core/server/api/handler";
import { assertCan } from "@bms-carvolf/core/server/auth/session";
import { can } from "@bms-carvolf/authorization/access";
import { idFromPath } from "@bms-carvolf/core/features/job-sheets/api";
import { getJobSummary } from "@bms-carvolf/core/features/jobs/queries";
import { CLOSED_STAGES } from "@bms-carvolf/core/features/jobs/service";
import { lineCatalogue } from "@bms-carvolf/core/features/estimates/queries";
import { vehicleCar, vehicleInMaster } from "@bms-carvolf/core/features/job-sheets/api-options";
import { carSizeOf } from "@bms-carvolf/core/features/services/car-size-queries";
import { partFits } from "@bms-carvolf/core/features/job-sheets/fitment";

/**
 * GET /api/v1/options/estimate?jobId=: the line catalogue Create Estimate offers for that job:
 * active services (pre-tax price) and active parts with stock available at the job's branch.
 * Every part is listed; `fits` names the cars it fits and `fitsVehicle` says whether it fits the
 * job's vehicle (or universal), so the app can show those first or hide the rest.
 * `vehicleInMaster` false: the car's make isn't in the Vehicle Master, so only universal parts count as fitting.
 * Services are priced for the car's size (`carSize`), as in options/job-card-lines.
 * `canSend` says whether the person may Save & Send (estimates/edit) or only save a draft.
 */
export const GET = apiRoute(async (request) => {
  const ctx = await assertCan("estimates", "create");
  const jobId = idFromPath(new URL(request.url).searchParams.get("jobId") ?? undefined, "This job no longer exists.");
  const job = await getJobSummary(ctx.garage.id, jobId);
  if (!job) throw new ApiError(404, "not_found", "This job no longer exists.");
  if (CLOSED_STAGES.includes(job.stage)) throw new ApiError(409, "rejected", `${job.jobNumber} is closed. Choose an open job.`);
  const carSize = await carSizeOf(ctx.garage.id, job.vehicle.id);
  const [catalogue, car] = await Promise.all([lineCatalogue(ctx.garage.id, job.branchId, carSize.size), vehicleCar(ctx.garage.id, job.vehicle.id)]);
  return ok({
    job: { id: job.id, jobNumber: job.jobNumber },
    carSize,
    pricedBySize: catalogue.pricedBySize,
    services: catalogue.services
      .filter((s) => s.isActive)
      .map((s) => ({ id: s.id, name: s.name, category: s.category, minutes: s.minutes, unitPrice: s.unitPrice, taxRate: s.taxRate })),
    parts: catalogue.parts
      .filter((p) => p.isActive)
      .map((p) => ({ id: p.id, partNumber: p.partNumber, name: p.name, brand: p.brand, unit: p.unit, unitPrice: p.sellingPrice, taxRate: p.taxRate, available: p.available, inStock: p.inStock, fits: p.fits, fitsVehicle: partFits(p, car) })),
    vehicleInMaster: vehicleInMaster(car),
    // false: the garage doesn't count stock; `available` is "0", show inStock only.
    trackQuantity: catalogue.parts[0]?.trackQuantity ?? (await getInventorySettings(ctx.garage.id)).trackQuantity,
    canSend: can(ctx.access, "estimates", "edit"),
  });
});
