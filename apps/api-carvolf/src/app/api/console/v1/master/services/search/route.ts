import { z } from "zod";
import { fieldErrorsFrom } from "@bms-carvolf/core/lib/action";
import { consoleRoute } from "@bms-carvolf/core/server/api/console-handler";
import { counts, line, masterSearch, type MasterRow } from "@bms-carvolf/core/server/api/console-master";
import { ApiError, ok, readJson } from "@bms-carvolf/core/server/api/handler";
import { listServiceCategories, searchServiceMaster } from "@bms-carvolf/core/features/platform/masters/service-queries";
import { formatDuration, formatPricePaise } from "@bms-carvolf/utils/format";

const schema = masterSearch(["services"] as const).extend({ categoryId: z.uuid().optional() });

/** POST /api/console/v1/master/services/search: master services, across categories or in one. Read only. */
export const POST = consoleRoute({ area: "service_master", read: true }, async (request) => {
  const parsed = schema.safeParse(await readJson(request));
  if (!parsed.success) throw new ApiError(422, "validation_failed", "Check the filters.", fieldErrorsFrom(parsed.error));
  const f = parsed.data;
  const r = await searchServiceMaster({ q: f.q || undefined, page: f.page, size: f.limit }, { categoryId: f.categoryId });
  const items: MasterRow[] = r.rows.map((s) => ({
    id: s.id,
    name: s.name,
    detail: line(s.categoryName, s.sacCode && `SAC ${s.sacCode}`),
    meta: line(formatPricePaise(s.defaultPrice), formatDuration(s.defaultMinutes), counts([s.garages, "garage"])),
    status: s.status,
  }));
  const stats = f.withSummary
    ? await listServiceCategories().then((cs) => [
        { label: "Categories", value: cs.length },
        { label: "Services", value: cs.reduce((n, c) => n + c.services, 0) },
        { label: "Active", value: cs.reduce((n, c) => n + c.active, 0) },
      ])
    : null;
  return ok({ items, page: f.page, limit: f.limit, total: r.total, stats });
});
