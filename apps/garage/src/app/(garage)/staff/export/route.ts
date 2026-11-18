import { loginState, recordStatus } from "@/config/status";
import { listStaff, STAFF_SORT } from "@/features/staff/queries";
import { formatMobile } from "@/lib/validation";
import { exportCsv, exportedCount, exportListParams, param, yesNo } from "@/server/export";

/**
 * GET /staff/export: the garage's staff with the list's search, filters and sort
 * (?q=&role=&status=&login=&sort=), through listStaff without pagination, capped at
 * EXPORT_ROW_LIMIT rows. Login is a state only; no invite links, tokens or password data.
 */
export function GET(request: Request) {
  return exportCsv({
    module: "staff",
    request,
    filename: (ctx) => `staff-${ctx.garage.code}`,
    build: async (ctx, sp) => {
      const filters = { roleId: param(sp, "role"), status: param(sp, "status"), login: param(sp, "login") };
      const { rows, total } = await listStaff(exportListParams(sp, STAFF_SORT), filters, ctx);
      return {
        header: ["Employee Code", "Name", "Designation", "Department", "Role", "Mobile", "Branches", "Login", "Driver", "Status"],
        rows: rows.map((r) => [
          r.employeeCode,
          r.name,
          r.designation,
          r.department,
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
