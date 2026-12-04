import { apiRoute, ok } from "@/server/api/handler";
import { assertCan } from "@/server/auth/session";
import { listFilters } from "@/features/job-sheets/api";
import { listJobSheets } from "@/features/job-sheets/queries";
import { parseListParams } from "@/lib/list-params";

/**
 * GET /api/v1/job-cards?tab=in_progress|awaiting_parts|awaiting_qc|all&assigned=me&q=&page=&size=
 * Open job cards at the chosen branch, newest activity first, as on the web's Job Cards list.
 */
export const GET = apiRoute(async (request) => {
  const ctx = await assertCan("job_sheets", "view");
  const url = new URL(request.url);
  const params = parseListParams(Object.fromEntries(url.searchParams));
  const { rows, total, tabCounts } = await listJobSheets(params, listFilters(url), ctx);
  return ok({ rows, total, tabCounts, page: params.page, size: params.size });
});
