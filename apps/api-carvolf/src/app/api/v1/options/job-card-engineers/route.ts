import { apiRoute, ok } from "@bms-carvolf/core/server/api/handler";
import { assertCan } from "@bms-carvolf/core/server/auth/session";
import { staffOptions } from "@bms-carvolf/core/features/inspections/queries";

/**
 * GET /api/v1/options/job-card-engineers: the garage's active staff, for Assign Engineer on a job card.
 * Separate from options/job-card, which needs the create right.
 */
export const GET = apiRoute(async () => {
  const ctx = await assertCan("job_sheets", "edit");
  return ok({ staff: await staffOptions(ctx.garage.id) });
});
