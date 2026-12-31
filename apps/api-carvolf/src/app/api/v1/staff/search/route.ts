import { apiRoute, ok, readJson } from "@bms-carvolf/core/server/api/handler";
import { assertCan } from "@bms-carvolf/core/server/auth/session";
import { searchText } from "@bms-carvolf/core/server/api/forms";
import { parseListParams } from "@bms-carvolf/core/lib/list-params";
import { STAFF_SORT } from "@bms-carvolf/core/features/staff/queries";
import { staffFilters, staffPage } from "@bms-carvolf/core/features/staff/api-views";

/**
 * POST /api/v1/staff/search with { "q": "…", "status"?, "sort"?, "page"?, "size"? }: the Staff list searched
 * as the web's (name, employee code, phone, email), in the same answer as GET /api/v1/staff. staff/view.
 */
export const POST = apiRoute(async (request) => {
  const ctx = await assertCan("staff", "view");
  const body = await readJson(request);
  const text = (v: unknown) => (typeof v === "string" || typeof v === "number" ? String(v) : undefined);
  const params = parseListParams({ q: searchText(body), sort: text(body.sort), page: text(body.page), size: text(body.size) }, STAFF_SORT);
  return ok(await staffPage(ctx, params, staffFilters(body)));
});
