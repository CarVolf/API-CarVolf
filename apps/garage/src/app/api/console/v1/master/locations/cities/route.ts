import { consoleRoute } from "@/server/api/console-handler";
import { fromAction, readJson } from "@/server/api/handler";
import { saveCity } from "@/features/platform/masters/location-actions";
import type { CityInput } from "@/features/platform/masters/schemas";

/** POST /api/console/v1/master/locations/cities with { stateId, name }: add a city, through the web's own action. */
export const POST = consoleRoute({ area: "locations" }, async (request) => {
  return fromAction(await saveCity(null, (await readJson(request)) as CityInput), 201);
});
