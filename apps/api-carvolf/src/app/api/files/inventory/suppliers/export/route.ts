import { activeState } from "@bms-carvolf/core/config/status";
import { listSuppliers, SUPPLIER_SORT } from "@bms-carvolf/core/features/inventory/suppliers/queries";
import { formatMobile } from "@bms-carvolf/core/lib/validation";
import { exportCsv, exportedCount, exportListParams, param, yesNo } from "@bms-carvolf/core/server/export";
import { surfaceRoute } from "@bms-carvolf/core/server/surface";

/**
 * GET /inventory/suppliers/export: the garage's suppliers with the list's search, status filter
 * and sort (?q=&status=&sort=), through listSuppliers without pagination, capped at
 * EXPORT_ROW_LIMIT rows. Bank details are never exported: the list query does not read them.
 */
function get(request: Request) {
  return exportCsv({
    module: "inventory",
    request,
    filename: (ctx) => `suppliers-${ctx.garage.code}`,
    build: async (ctx, sp) => {
      const { rows, total } = await listSuppliers(exportListParams(sp, SUPPLIER_SORT), { status: param(sp, "status") }, ctx);
      return {
        header: ["Supplier", "Type", "Contact", "Phone", "GSTIN", "Payment Terms (Days)", "Open POs", "Default", "Status"],
        rows: rows.map((r) => [
          r.name,
          r.type,
          r.contactPerson,
          formatMobile(r.phone),
          r.gstin,
          r.paymentTermsDays,
          r.openPos,
          yesNo(r.isDefault),
          (r.isActive ? activeState.active : activeState.inactive).label,
        ]),
        audit: { entityType: "supplier", summary: `Exported ${exportedCount(rows.length, total, "supplier")}` },
      };
    },
  });
}

export const GET = surfaceRoute(get);
