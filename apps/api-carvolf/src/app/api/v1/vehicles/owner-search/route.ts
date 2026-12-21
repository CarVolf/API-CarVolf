import { apiRoute, fromAction, readJson } from "@bms-carvolf/core/server/api/handler";
import { assertCan } from "@bms-carvolf/core/server/auth/session";
import { searchText } from "@bms-carvolf/core/server/api/forms";
import { searchOwners } from "@bms-carvolf/core/features/vehicles/actions";

/**
 * POST /api/v1/vehicles/owner-search with { "q": "98290 12345" }: customers by mobile number or name,
 * the web's search for Create Job Card's "Different Customer" and a vehicle's owner (vehicles/view).
 * Customers sharing a number are all listed, never merged. In a POST body so names and phone
 * numbers stay out of URLs.
 */
export const POST = apiRoute(async (request) => {
  // 403 before any query; the action checks the same right again.
  await assertCan("vehicles", "view");
  return fromAction(await searchOwners(searchText(await readJson(request))));
});
