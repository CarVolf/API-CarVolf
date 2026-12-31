import { rwrCsv } from "@bms-carvolf/core/features/rwr/export";
import { rwrCasesForExport } from "@bms-carvolf/core/features/rwr/queries";
import { parseRwrFilters, periodLabel } from "@bms-carvolf/core/features/rwr/schemas";
import { exportCsv } from "@bms-carvolf/core/server/export";
import { surfaceRoute } from "@bms-carvolf/core/server/surface";

/** GET /rwr/export: RWR cases for the active branch with the screen's filters (?period=&tab=&reason=&q=), capped at RWR_EXPORT_LIMIT rows. */
function get(request: Request) {
  return exportCsv({
    module: "rwr",
    request,
    filename: (ctx) => `rwr-${ctx.garage.code}`,
    build: async (ctx, sp) => {
      const filters = parseRwrFilters(sp);
      const rows = await rwrCasesForExport(ctx.garage.id, ctx.branch.id, filters);
      return {
        csv: rwrCsv(rows),
        audit: { entityType: "rwr_case", summary: `Exported ${rows.length} RWR cases (${ctx.branch.name}, ${periodLabel(filters.period).toLowerCase()})` },
      };
    },
  });
}

export const GET = surfaceRoute(get);
