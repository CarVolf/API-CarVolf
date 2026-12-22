import { apiRoute, fromAction, readJson } from "@bms-carvolf/core/server/api/handler";
import { can } from "@bms-carvolf/authorization/access";
import { assertCan } from "@bms-carvolf/core/server/auth/session";
import { searchText } from "@bms-carvolf/core/server/api/forms";
import { searchCheckInVehicles } from "@bms-carvolf/core/features/check-in/actions";

/**
 * POST /api/v1/check-ins/vehicle-search with { "q": "MH12" }: the vehicle search of New Check-In and
 * Create Job Card (registration, owner mobile or owner name), each with any open job. Needs
 * check_in/create, or job_sheets/create for Create Job Card; checked here first, so a refusal is a
 * 403, not the action's 409.
 */
export const POST = apiRoute(async (request, ctx) => {
  await assertCan(can(ctx.access, "check_in", "create") ? "check_in" : "job_sheets", "create");
  return fromAction(await searchCheckInVehicles(searchText(await readJson(request))));
});
