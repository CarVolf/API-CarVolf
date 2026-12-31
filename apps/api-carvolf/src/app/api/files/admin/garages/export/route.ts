import { garagesForExport } from "@bms-carvolf/core/features/platform/garages/queries";
import { parseGarageFilters } from "@bms-carvolf/core/features/platform/garages/schemas";
import { garageStatus } from "@bms-carvolf/core/config/status";
import { exportPlatformCsv } from "@bms-carvolf/core/server/export";
import { surfaceRoute } from "@bms-carvolf/core/server/surface";

/** GET /admin/garages/export: garages with the list's filters (?q=&status=&plan=&city=). Console users with the Garages area only. */
function get(request: Request) {
  return exportPlatformCsv({
    area: "garages",
    request,
    filename: () => "garages",
    build: async (_ctx, sp) => {
      const rows = await garagesForExport(parseGarageFilters(sp));
      return {
        header: ["Code", "Garage", "Status", "Owner", "Owner Email", "City", "State", "Plan", "Cycle", "Vehicles", "Joined"],
        rows: rows.map((r) => [
          r.code,
          r.name,
          garageStatus[r.status].label,
          r.ownerName,
          r.ownerEmail,
          r.city,
          r.state,
          r.planName,
          r.cycle,
          r.vehicles,
          r.createdAt.toISOString().slice(0, 10),
        ]),
        audit: { entityType: "garage", summary: `Exported ${rows.length} garages` },
      };
    },
  });
}

export const GET = surfaceRoute(get);
