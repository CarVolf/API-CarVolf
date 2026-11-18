import { workOrderStatus } from "@/config/status";
import { hasAssignedSheets, JOB_SHEET_SORT, listJobSheets } from "@/features/job-sheets/queries";
import { JOB_SHEET_TABS, type JobSheetTab } from "@/features/job-sheets/schemas";
import { paiseToCsv } from "@/lib/csv";
import { exportCsv, exportedCount, exportListParams, isoDateTimeIST, param, yesNo } from "@/server/export";

/**
 * GET /job-sheets/export: the active branch's job sheets with the list's tab, search, filters and
 * sort (?tab=&q=&status=&engineer=&date=&sort=), through listJobSheets without pagination, capped
 * at EXPORT_ROW_LIMIT rows. Without ?engineer= it opens on "My Jobs" exactly when the page does.
 */
export function GET(request: Request) {
  return exportCsv({
    module: "job_sheets",
    request,
    filename: (ctx) => `job-sheets-${ctx.branch.code}`,
    build: async (ctx, sp) => {
      const rawTab = param(sp, "tab") ?? "";
      const tab: JobSheetTab = (JOB_SHEET_TABS as readonly string[]).includes(rawTab) ? (rawTab as JobSheetTab) : "in_progress";
      const engineer = param(sp, "engineer") ?? ((await hasAssignedSheets(ctx)) ? "me" : "all");
      const { rows, total } = await listJobSheets(exportListParams(sp, JOB_SHEET_SORT), { tab, status: param(sp, "status"), engineer, date: param(sp, "date") }, ctx);
      return {
        header: ["WO No.", "Job ID", "Customer", "Vehicle", "Registration", "Engineer", "Bay", "Started", "Expected", "Overdue", "Status", "Est. Total"],
        rows: rows.map((r) => [
          r.number,
          r.jobNumber,
          r.customerName,
          r.vehicle,
          r.registrationNo,
          r.engineer,
          r.bay,
          isoDateTimeIST(r.startedAt),
          isoDateTimeIST(r.expectedDeliveryAt),
          yesNo(r.overdue),
          workOrderStatus[r.status].label,
          paiseToCsv(r.estimatedTotal),
        ]),
        audit: { entityType: "work_order", summary: `Exported ${exportedCount(rows.length, total, "job sheet")} (${ctx.branch.name})` },
      };
    },
  });
}
