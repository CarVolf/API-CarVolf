import { apiRoute, fromAction, ok, readJson } from "@bms-carvolf/core/server/api/handler";
import { saveGarageService } from "@bms-carvolf/core/features/services/actions";
import { assertManageServices, assertViewServices } from "@bms-carvolf/core/features/services/guard";
import { listOwnServices } from "@bms-carvolf/core/features/services/queries";
import type { GarageServiceInput } from "@bms-carvolf/core/features/services/schemas";

/**
 * GET /api/v1/services: the garage's own services, on and off, by category then name, as Settings → Services on
 * the web. Needs settings/view and Services (job_services) on for the garage; 403 otherwise. `canEdit` says
 * whether this person may change them. Price and sizePrices in paise before GST, taxRate in basis points.
 */
export const GET = apiRoute(async () => {
  const { canEdit } = await assertViewServices();
  return ok({ canEdit, services: await listOwnServices() });
});

/** POST /api/v1/services: Add Service, the web's form (`garageServiceSchema`). 201 { id }; 422 with field errors. */
export const POST = apiRoute(async (request) => {
  // 403 before the action, which checks the same again.
  await assertManageServices();
  return fromAction(await saveGarageService(null, (await readJson(request)) as GarageServiceInput), 201);
});
