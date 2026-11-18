import { completedCsv } from "@/features/completed/export";
import { completedForExport } from "@/features/completed/queries";
import { parseCompletedFilters } from "@/features/completed/schemas";
import { exportCsv } from "@/server/export";

/**
 * GET /completed/export: completed services for the active branch with the list's filters
 * (?year=&service=&technician=&payment=&q=), capped at COMPLETED_EXPORT_LIMIT rows.
 */
export function GET(request: Request) {
  return exportCsv({
    module: "completed",
    request,
    filename: (ctx) => `completed-${ctx.garage.code}`,
    build: async (ctx, sp) => {
      const filters = parseCompletedFilters(sp);
      const rows = await completedForExport(ctx.garage.id, ctx.branch.id, filters);
      return {
        csv: completedCsv(rows),
        audit: { entityType: "job", summary: `Exported ${rows.length} completed services (${ctx.branch.name}, ${filters.year ?? "all years"})` },
      };
    },
  });
}
