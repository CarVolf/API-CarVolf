import { formatDateTime } from "@bms-carvolf/utils/format";
import { addDays } from "@/features/overview/periods";
import { collectionsCsv, gstCsv, salesCsv, stockCsv, turnaroundCsv, type CsvHeader } from "@/features/reports/export";
import { EXPORT_ROW_LIMIT, loadReport, reportSetup } from "@/features/reports/load";
import { isReportKey, reportDef } from "@/features/reports/reports";
import { assertCan, ForbiddenError } from "@/server/auth/session";
import { exportCsv } from "@/server/export";

type Props = { params: Promise<{ report: string }> };

/**
 * GET /reports/<report>/export?period=&branch=: the report as CSV. Needs Reports · Export and
 * View on the report's source module (PERM-127); exportCsv checks the first, rate-limits and
 * logs the export.
 */
export async function GET(request: Request, { params }: Props) {
  const { report } = await params;
  if (!isReportKey(report)) return new Response("Not found", { status: 404 });
  const def = reportDef(report);
  try {
    await assertCan(def.source, "view");
  } catch (err) {
    if (err instanceof ForbiddenError) return new Response(err.message, { status: 403, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
    throw err;
  }
  const sp = new URL(request.url).searchParams;
  return exportCsv({
    module: "reports",
    request,
    filename: (ctx) => `${report}-report-${reportSetup(sp, ctx, report).branchCode}`,
    build: async (ctx) => {
      const s = reportSetup(sp, ctx, report);
      const loaded = await loadReport(report, s.scope, s.range, EXPORT_ROW_LIMIT);
      const head: CsvHeader = {
        report: def.label,
        garage: ctx.garage.name,
        branch: s.branchName,
        period: s.periodLabel,
        ...(def.periodic ? { from: s.range.from, to: addDays(s.range.to, -1) } : { from: s.today, to: s.today }),
        generated: formatDateTime(new Date()),
      };
      const csv = (() => {
        switch (loaded.key) {
          case "sales":
            return salesCsv(head, loaded.data);
          case "collections":
            return collectionsCsv(head, loaded.data);
          case "gst":
            return gstCsv(head, loaded.data);
          case "stock":
            return stockCsv(head, loaded.data);
          case "turnaround":
            return turnaroundCsv(head, loaded.data, formatDateTime);
        }
      })();
      return {
        csv,
        audit: { entityType: "report", summary: `Exported the ${def.label} report (${s.branchName}, ${s.periodLabel.toLowerCase()})` },
      };
    },
  });
}
