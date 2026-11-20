import { qcResult } from "@/config/status";
import { QC_HISTORY_SORT, qcHistory } from "@/features/qc/queries";
import { exportCsv, exportedCount, exportListParams, isoDateTimeIST, param } from "@/server/export";

/**
 * GET /qc/history/export: completed QC checks at the active branch with the list's search, result
 * filter and sort (?q=&result=&sort=), through qcHistory without pagination, capped at
 * EXPORT_ROW_LIMIT rows.
 */
export function GET(request: Request) {
  return exportCsv({
    module: "qc",
    request,
    filename: (ctx) => `qc-history-${ctx.branch.code}`,
    build: async (ctx, sp) => {
      const { rows, total } = await qcHistory(exportListParams(sp, QC_HISTORY_SORT), { result: param(sp, "result") }, ctx);
      return {
        header: ["Checked", "Job Card No.", "Job ID", "Vehicle", "Registration", "Attempt", "Result", "Score", "Failed Items", "Inspector"],
        rows: rows.map((r) => [
          isoDateTimeIST(r.checkedAt),
          r.number,
          r.jobNumber,
          r.vehicle,
          r.registrationNo,
          r.attempt,
          qcResult[r.result].label,
          r.score,
          r.failedItems.join("; "),
          r.inspector,
        ]),
        audit: { entityType: "qc_check", summary: `Exported ${exportedCount(rows.length, total, "QC check")} (${ctx.branch.name})` },
      };
    },
  });
}
