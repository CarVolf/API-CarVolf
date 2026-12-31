import { purchaseOrderStatus } from "@bms-carvolf/core/config/status";
import { listPurchaseOrders, PO_SORT } from "@bms-carvolf/core/features/inventory/purchase-orders/queries";
import { paiseToCsv } from "@bms-carvolf/core/lib/csv";
import { exportCsv, exportedCount, exportListParams, isoDateIST, param } from "@bms-carvolf/core/server/export";
import { surfaceRoute } from "@bms-carvolf/core/server/surface";

/**
 * GET /inventory/purchase-orders/export: the garage's purchase orders with the list's search,
 * filters and sort (?q=&status=&supplier=&sort=), through listPurchaseOrders without pagination,
 * capped at EXPORT_ROW_LIMIT rows.
 */
function get(request: Request) {
  return exportCsv({
    module: "inventory",
    request,
    filename: (ctx) => `purchase-orders-${ctx.garage.code}`,
    build: async (ctx, sp) => {
      const { rows, total } = await listPurchaseOrders(exportListParams(sp, PO_SORT), { status: param(sp, "status"), supplier: param(sp, "supplier") }, ctx);
      return {
        header: ["PO No.", "Date", "Supplier", "Items", "Total", "Status", "Expected"],
        rows: rows.map((r) => [r.number, isoDateIST(r.createdAt), r.supplierName, r.items, paiseToCsv(r.total), purchaseOrderStatus[r.status].label, r.expectedDate]),
        audit: { entityType: "purchase_order", summary: `Exported ${exportedCount(rows.length, total, "purchase order")}` },
      };
    },
  });
}

export const GET = surfaceRoute(get);
