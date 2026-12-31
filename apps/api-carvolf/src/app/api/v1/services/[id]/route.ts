import { ApiError, apiRoute, fromAction, readJson } from "@bms-carvolf/core/server/api/handler";
import { idFromPath } from "@bms-carvolf/core/features/job-sheets/api";
import { deleteGarageService, saveGarageService } from "@bms-carvolf/core/features/services/actions";
import { assertManageServices } from "@bms-carvolf/core/features/services/guard";
import type { GarageServiceInput } from "@bms-carvolf/core/features/services/schemas";

const GONE = "This service no longer exists.";
/** The action saves the whole form, so a field left out would be reset without anyone asking. `parts` and `sizePrices` may be: they then stay. */
const FORM = ["name", "category", "sacCode", "price", "minutes", "timeUnit", "taxRate", "isActive"];

/** PUT /api/v1/services/{id}: Edit Service, the whole form. Documents already made keep their own lines and prices. */
export const PUT = apiRoute<{ id: string }>(async (request, _ctx, route) => {
  await assertManageServices();
  const id = idFromPath((await route.params).id, GONE);
  const body = await readJson(request);
  const missing = FORM.filter((key) => body[key] === undefined);
  if (missing.length) throw new ApiError(400, "invalid_request", `Send the whole form. Missing: ${missing.join(", ")}.`);
  return fromAction(await saveGarageService(id, body as GarageServiceInput));
});

/** DELETE /api/v1/services/{id}. One a job card, estimate or invoice uses is archived instead: `{ archived: true }`. */
export const DELETE = apiRoute<{ id: string }>(async (_request, _ctx, route) => {
  await assertManageServices();
  return fromAction(await deleteGarageService(idFromPath((await route.params).id, GONE)));
});
