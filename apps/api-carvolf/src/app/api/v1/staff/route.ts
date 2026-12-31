import { apiRoute, ok } from "@bms-carvolf/core/server/api/handler";
import { assertCan } from "@bms-carvolf/core/server/auth/session";
import { parseListParams } from "@bms-carvolf/core/lib/list-params";
import { STAFF_SORT } from "@bms-carvolf/core/features/staff/queries";
import { staffFilters, staffPage } from "@bms-carvolf/core/features/staff/api-views";

/**
 * GET /api/v1/staff?status=active|disabled&sort=name|code|role|status.asc|desc&page=&size=
 * The web's Staff list (staff/view), garage-wide, by name. No search here: names and phone numbers go in a
 * POST body (POST /api/v1/staff/search), never in a URL.
 */
export const GET = apiRoute(async (request) => {
  const ctx = await assertCan("staff", "view");
  const query = Object.fromEntries(new URL(request.url).searchParams);
  const listParams = { ...query };
  delete listParams.q;
  return ok(await staffPage(ctx, parseListParams(listParams, STAFF_SORT), staffFilters(query)));
});
