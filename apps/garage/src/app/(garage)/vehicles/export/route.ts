import { vehicleStatus } from "@/config/status";
import { listVehicles, VEHICLE_SORT } from "@/features/vehicles/queries";
import { FUEL_LABELS } from "@/features/vehicles/schemas";
import { formatMobile } from "@/lib/validation";
import { exportCsv, exportedCount, exportListParams, isoDateIST, param } from "@/server/export";

/**
 * GET /vehicles/export: the garage's vehicles with the list's search, filters and sort
 * (?q=&fuel=&status=&sort=), through listVehicles without pagination, capped at
 * EXPORT_ROW_LIMIT rows.
 */
export function GET(request: Request) {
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
          r.fuel ? FUEL_LABELS[r.fuel] : "",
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
