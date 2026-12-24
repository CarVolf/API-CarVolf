import { z } from "zod";
import { fieldErrorsFrom } from "@bms-carvolf/core/lib/action";
import { consoleRoute } from "@bms-carvolf/core/server/api/console-handler";
import { masterSearch, type MasterRow } from "@bms-carvolf/core/server/api/console-master";
import { ApiError, ok, readJson } from "@bms-carvolf/core/server/api/handler";

const schema = masterSearch(["services"] as const).extend({ categoryId: z.uuid().optional() });

/**
 * POST /api/console/v1/master/services/search: always an empty page. Garages have managed their own services since
 * 24 Dec 2026, so CarVolf has no service list; the route stays for the app versions that still open one.
 */
export const POST = consoleRoute({ area: "service_master", read: true }, async (request) => {
  const parsed = schema.safeParse(await readJson(request));
  if (!parsed.success) throw new ApiError(422, "validation_failed", "Check the filters.", fieldErrorsFrom(parsed.error));
  const f = parsed.data;
  const items: MasterRow[] = [];
  const stats = f.withSummary ? ["Categories", "Services", "Active"].map((label) => ({ label, value: 0 })) : null;
  return ok({ items, page: f.page, limit: f.limit, total: 0, stats });
});
