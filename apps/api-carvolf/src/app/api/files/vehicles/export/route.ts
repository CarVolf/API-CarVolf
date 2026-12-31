import { vehicleStatus } from "@bms-carvolf/core/config/status";
import { listVehicles, VEHICLE_SORT } from "@bms-carvolf/core/features/vehicles/queries";
import { formatMobile } from "@bms-carvolf/core/lib/validation";
import { exportCsv, exportedCount, exportListParams, isoDateIST, param } from "@bms-carvolf/core/server/export";
import { surfaceRoute } from "@bms-carvolf/core/server/surface";

/**
 * GET /vehicles/export: the garage's vehicles with the list's search, filters and sort
 * (?q=&fuel=&status=&sort=), through listVehicles without pagination, capped at
 * EXPORT_ROW_LIMIT rows.
 */
function get(request: Request) {
  return exportCsv({
    module: "vehicles",
    request,
    filename: (ctx) => `vehicles-${ctx.garage.code}`,
    build: async (ctx, sp) => {
      const { rows, total } = await listVehicles(exportListParams(sp, VEHICLE_SORT), { fuel: param(sp, "fuel"), status: param(sp, "status") }, ctx);
      return {
        header: ["Registration", "Make", "Model", "Variant", "Year", "Fuel", "Owner", "Owner Mobile", "Last Service", "Status"],
        rows: rows.map((r) => [
          r.registrationNo,
          r.make,
          r.model,
          r.variant,
          r.year,
          r.fuelName ?? r.fuel ?? "",
          r.ownerName,
          formatMobile(r.ownerPhone),
          isoDateIST(r.lastService),
          vehicleStatus[r.status].label,
        ]),
        audit: { entityType: "vehicle", summary: `Exported ${exportedCount(rows.length, total, "vehicle")}` },
      };
    },
  });
}

export const GET = surfaceRoute(get);
