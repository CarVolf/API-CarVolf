import type { Metadata } from "next";
import { ExportCsvButton } from "@/components/data-table/export-button";
import { Pagination } from "@/components/data-table/pagination";
import { TableToolbar } from "@/components/data-table/table-toolbar";
import { UrlSelectFilter } from "@/components/data-table/url-select-filter";
import { Card } from "@/components/ui/card";
import { qcResult } from "@/config/status";
import { QcOverview } from "@/features/qc/qc-overview";
import { QcHistoryTable } from "@/features/qc/qc-tables";
import { QC_HISTORY_SORT, qcHistory } from "@/features/qc/queries";
import { parseListParams } from "@/lib/list-params";
import { requireModule } from "@/server/auth/session";
import { SectionTabs } from "@/components/layout/section-tabs";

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
        branchName={ctx.branch.name}
        actions={<ExportCsvButton href="/qc/history/export" params={sp} access={ctx.access} module="qc" />}
        sectionTabs={<SectionTabs entry="service_order" access={ctx.access} label="Job Cards" className="mb-0" />}
      />
      <Card className="gap-0 py-0">
        <TableToolbar placeholder="job card number, Job ID or registration">
          <UrlSelectFilter param="result" label="Result" options={RESULT_OPTIONS} />
        </TableToolbar>
        <QcHistoryTable rows={rows} filtered={Boolean(params.q || result)} />
        <Pagination total={total} page={params.page} size={params.size} />
      </Card>
    </>
  );
}
