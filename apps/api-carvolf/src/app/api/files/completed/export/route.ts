import { completedCsv } from "@bms-carvolf/core/features/completed/export";
import { completedForExport } from "@bms-carvolf/core/features/completed/queries";
import { parseCompletedFilters } from "@bms-carvolf/core/features/completed/schemas";
import { exportCsv } from "@bms-carvolf/core/server/export";
import { surfaceRoute } from "@bms-carvolf/core/server/surface";

/**
 * GET /completed/export: completed jobs for the active branch with the list's filters
 * (?year=&technician=&payment=&q=), capped at COMPLETED_EXPORT_LIMIT rows.
 */
function get(request: Request) {
  return exportCsv({
    module: "completed",
    request,
    filename: (ctx) => `completed-${ctx.garage.code}`,
    build: async (ctx, sp) => {
      const filters = parseCompletedFilters(sp);
      const rows = await completedForExport(ctx.garage.id, ctx.branch.id, filters);
      return {
        csv: completedCsv(rows),
        audit: { entityType: "job", summary: `Exported ${rows.length} completed jobs (${ctx.branch.name}, ${filters.year ?? "all years"})` },
      };
    },
  });
}

export const GET = surfaceRoute(get);
