import { billState, deliveryStatus } from "@bms-carvolf/core/config/status";
import { DELIVERY_SORT, listDeliveries } from "@bms-carvolf/core/features/delivery/queries";
import { DELIVERY_TAB_LABELS, DELIVERY_TABS, type DeliveryTab } from "@bms-carvolf/core/features/delivery/schemas";
import { paiseToCsv } from "@bms-carvolf/core/lib/csv";
import { exportCsv, exportedCount, exportListParams, isoDateTimeIST, param } from "@bms-carvolf/core/server/export";
import { surfaceRoute } from "@bms-carvolf/core/server/surface";

/**
 * GET /delivery/export: vehicles at the active branch on the list's tab, with its search and sort
 * (?tab=&q=&sort=), through listDeliveries without pagination, capped at EXPORT_ROW_LIMIT rows.
 * Gate pass scan tokens and OTPs never leave the delivery queries.
 */
function get(request: Request) {
  return exportCsv({
    module: "delivery",
    request,
    filename: (ctx) => `delivery-${ctx.branch.code}`,
    build: async (ctx, sp) => {
      const rawTab = param(sp, "tab") ?? "";
      const tab: DeliveryTab = (DELIVERY_TABS as readonly string[]).includes(rawTab) ? (rawTab as DeliveryTab) : DELIVERY_TABS[0];
      const { rows, total } = await listDeliveries(ctx, exportListParams(sp, DELIVERY_SORT), tab);
      return {
        header: ["Job ID", "Job Card No.", "Customer", "Vehicle", "Registration", "Bill", "Balance", "Status", "Gate Pass No.", "Ready Since", "Delivered"],
        rows: rows.map((r) => [
          r.jobNumber,
          r.woNumber,
          r.customerName,
          r.vehicle,
          r.registrationNo,
          billState[r.bill].label,
          r.balance == null ? "" : paiseToCsv(r.balance),
          deliveryStatus[r.status].label,
          r.gatePassNumber,
          isoDateTimeIST(r.readyAt),
          isoDateTimeIST(r.deliveredAt),
        ]),
        audit: {
          entityType: "delivery",
          summary: `Exported ${exportedCount(rows.length, total, "delivery", "deliveries")} (${ctx.branch.name}, ${DELIVERY_TAB_LABELS[tab].toLowerCase()})`,
        },
      };
    },
  });
}

export const GET = surfaceRoute(get);
