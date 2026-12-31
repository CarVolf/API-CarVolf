import { loginState, recordStatus } from "@bms-carvolf/core/config/status";
import { listStaff, STAFF_SORT } from "@bms-carvolf/core/features/staff/queries";
import { formatMobile } from "@bms-carvolf/core/lib/validation";
import { exportCsv, exportedCount, exportListParams, param, yesNo } from "@bms-carvolf/core/server/export";
import { surfaceRoute } from "@bms-carvolf/core/server/surface";

/**
 * GET /staff/export: the garage's staff with the list's search, filters and sort
 * (?q=&role=&status=&login=&sort=), through listStaff without pagination, capped at
 * EXPORT_ROW_LIMIT rows. Login is a state only; no invite links, tokens or password data.
 */
function get(request: Request) {
  return exportCsv({
    module: "staff",
    request,
    filename: (ctx) => `staff-${ctx.garage.code}`,
    build: async (ctx, sp) => {
      const filters = { roleId: param(sp, "role"), status: param(sp, "status"), login: param(sp, "login") };
      const { rows, total } = await listStaff(exportListParams(sp, STAFF_SORT), filters, ctx);
      return {
        header: ["Employee Code", "Name", "Designation", "Role", "Mobile", "Branches", "Login", "Driver", "Status"],
        rows: rows.map((r) => [
          r.employeeCode,
          r.name,
          r.designation,
          r.roleName,
          formatMobile(r.phone),
          r.branches,
          loginState[r.login].label,
          yesNo(r.isDriver),
          recordStatus[r.status].label,
        ]),
        audit: { entityType: "staff", summary: `Exported ${exportedCount(rows.length, total, "staff member")}` },
      };
    },
  });
}

export const GET = surfaceRoute(get);
