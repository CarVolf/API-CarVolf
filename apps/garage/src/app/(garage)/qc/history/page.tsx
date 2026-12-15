import type { Metadata } from "next";
import { ExportCsvButton } from "@/components/data-table/export-button";
import { Pagination } from "@/components/data-table/pagination";
import { TableToolbar } from "@/components/data-table/table-toolbar";
import { UrlSelectFilter } from "@/components/data-table/url-select-filter";
import { Card } from "@bms-carvolf/ui/card";
import { qcResult } from "@bms-carvolf/core/config/status";
import { QcOverview } from "@/features/qc/qc-overview";
import { QcHistoryTable } from "@/features/qc/qc-tables";
import { QC_HISTORY_SORT, qcHistory } from "@bms-carvolf/core/features/qc/queries";
import { parseListParams } from "@bms-carvolf/core/lib/list-params";
import { requireModule } from "@bms-carvolf/core/server/auth/session";

export const metadata: Metadata = { title: "QC History" };

const RESULT_OPTIONS = (["pass", "fail"] as const).map((r) => ({ value: r, label: qcResult[r].label }));

export default async function QcHistoryPage({ searchParams }: PageProps<"/qc/history">) {
  const ctx = await requireModule("qc");
  const sp = await searchParams;
  const params = parseListParams(sp, QC_HISTORY_SORT);
  const result = typeof sp.result === "string" ? sp.result : undefined;
  const { rows, total } = await qcHistory(params, { result });
  return (
    <>
      <QcOverview
        actions={<ExportCsvButton href="/qc/history/export" params={sp} access={ctx.access} module="qc" />}
        filters={
          <TableToolbar inline placeholder="job card number, Job ID or registration">
            <UrlSelectFilter param="result" label="Result" options={RESULT_OPTIONS} />
          </TableToolbar>
        }
        access={ctx.access}
      />
      <Card className="gap-0 py-0">
        <QcHistoryTable rows={rows} filtered={Boolean(params.q || result)} />
        <Pagination total={total} page={params.page} size={params.size} />
      </Card>
    </>
  );
}
