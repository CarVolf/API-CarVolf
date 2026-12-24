import { ApiError, apiRoute, fromAction, readJson } from "@bms-carvolf/core/server/api/handler";
import { idFromPath } from "@bms-carvolf/core/features/job-sheets/api";
import { setGarageServiceActive } from "@bms-carvolf/core/features/services/actions";
import { assertManageServices } from "@bms-carvolf/core/features/services/guard";

/** POST /api/v1/services/{id}/status { active }: the switch on a service's row. Off keeps it in the list and out of every picker. */
export const POST = apiRoute<{ id: string }>(async (request, _ctx, route) => {
  await assertManageServices();
  const id = idFromPath((await route.params).id, "This service no longer exists.");
  const { active } = await readJson(request);
  if (typeof active !== "boolean") throw new ApiError(400, "invalid_request", "Send active as true or false.");
  return fromAction(await setGarageServiceActive(id, active));
});
