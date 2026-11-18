import { CUSTOMER_SORT, listCustomers } from "@/features/customers/queries";
import { CUSTOMER_TYPE_LABELS } from "@/features/customers/schemas";
import { paiseToCsv } from "@/lib/csv";
import { formatMobile } from "@/lib/validation";
import { exportCsv, exportedCount, exportListParams, isoDateIST, param } from "@/server/export";

/**
 * GET /customers/export: the garage's customers with the list's search, type filter and sort
 * (?q=&type=&sort=), through listCustomers without pagination, capped at EXPORT_ROW_LIMIT rows.
 */
export function GET(request: Request) {
  return exportCsv({
    module: "customers",
    request,
    filename: (ctx) => `customers-${ctx.garage.code}`,
    build: async (ctx, sp) => {
      const { rows, total } = await listCustomers(exportListParams(sp, CUSTOMER_SORT), { type: param(sp, "type") }, ctx);
      return {
        header: ["Code", "Customer", "Company", "Type", "Mobile", "City", "Vehicles", "Last Visit", "Lifetime Spend"],
        rows: rows.map((r) => [
          r.code,
          r.name,
          r.companyName,
          CUSTOMER_TYPE_LABELS[r.type],
          formatMobile(r.phone),
          r.city,
          r.vehicles,
          isoDateIST(r.lastVisit),
          paiseToCsv(r.lifetimeSpend),
        ]),
        audit: { entityType: "customer", summary: `Exported ${exportedCount(rows.length, total, "customer")}` },
      };
    },
  });
}
