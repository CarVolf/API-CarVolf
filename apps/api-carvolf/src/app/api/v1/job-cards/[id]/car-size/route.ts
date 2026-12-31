import { apiRoute, ApiError, fromAction, readJson } from "@bms-carvolf/core/server/api/handler";
import { assertCan } from "@bms-carvolf/core/server/auth/session";
import { idFromPath } from "@bms-carvolf/core/features/job-sheets/api";
import { setCarSize } from "@bms-carvolf/core/features/job-sheets/actions";
import { isCarSize } from "@bms-carvolf/core/features/services/car-size";

/**
 * PUT /api/v1/job-cards/{id}/car-size with { "carSize": "hatchback" | "sedan" | "suv" | "luxury" }:
 * saves the size on the job card's vehicle, through the web's setCarSize. Lines already on the card
 * keep their price; read options/job-card-lines again for the new ones. Not on closed or locked cards.
 */
export const PUT = apiRoute<{ id: string }>(async (request, _session, route) => {
  await assertCan("job_sheets", "edit");
  const id = idFromPath((await route.params).id);
  const { carSize } = await readJson(request);
  if (!isCarSize(carSize)) throw new ApiError(422, "validation_failed", "Choose a car size.", { carSize: ["Choose a car size."] });
  return fromAction(await setCarSize(id, carSize));
});
