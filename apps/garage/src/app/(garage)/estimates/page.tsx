import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Plus } from "lucide-react";
import { ExportCsvButton } from "@/components/data-table/export-button";
import { Pagination } from "@/components/data-table/pagination";
import { TableToolbar } from "@/components/data-table/table-toolbar";
import { UrlSelectFilter } from "@/components/data-table/url-select-filter";
import { PageHeader } from "@/components/layout/page-header";
import { PageTabs } from "@/components/layout/page-tabs";
import { TabsRow } from "@/components/layout/tabs-row";
import { StatCard } from "@/components/layout/stat-card";
import { Button } from "@bms-carvolf/ui/button";
import { Card } from "@bms-carvolf/ui/card";
import { EstimatesTable } from "@/features/estimates/estimates-table";
import { ESTIMATE_SORT, estimateStats, listEstimates } from "@bms-carvolf/core/features/estimates/queries";
import { ESTIMATE_FILTERS } from "@bms-carvolf/core/features/estimates/schemas";
import { can } from "@bms-carvolf/authorization/access";
import { formatINR } from "@bms-carvolf/utils/format";
import { parseListParams } from "@bms-carvolf/core/lib/list-params";
import { requireModule } from "@bms-carvolf/core/server/auth/session";
import { estimateStatus } from "@bms-carvolf/core/config/status";

export const metadata: Metadata = { title: "Estimates" };

const STATUS_OPTIONS = ESTIMATE_FILTERS.map((s) => ({ value: s, label: estimateStatus[s].label }));

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function EstimatesPage({ searchParams }: Props) {
  const ctx = await requireModule("estimates");
  const sp = await searchParams;
  await connection(); // "Expired" depends on today's date
  const params = parseListParams(sp, ESTIMATE_SORT);
  const status = typeof sp.status === "string" ? sp.status : undefined;
  const [{ rows, total }, stats] = await Promise.all([listEstimates(params, { status }), estimateStats()]);
  const canCreate = can(ctx.access, "estimates", "create");

  return (
    <>
      <PageHeader title="Estimates" description="Quotes; approval opens the job card." />
      <PageTabs
        label="Estimates"
        tabs={[{ href: "/estimates", label: "Estimates" }]}
        actions={
          <>
            <ExportCsvButton href="/estimates/export" params={sp} access={ctx.access} module="estimates" iconOnly />
            {canCreate && (
              <Button asChild><Link href="/estimates/new"><Plus />Create Estimate</Link></Button>
            )}
          </>
        }
      />
      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Open" value={stats.open} hint="Drafts and sent, on open jobs" />
        <StatCard label="Awaiting Approval" value={stats.awaiting} />
        <StatCard label="Approved (30 Days)" value={stats.approved30} />
        <StatCard label="Avg. Value" value={stats.avgValue != null ? formatINR(stats.avgValue / 100) : "—"} hint="Estimates sent in the last 30 days" />
      </div>
      <TabsRow
        filters={
          <TableToolbar inline placeholder="Estimate no., Job ID, customer, mobile or registration">
            <UrlSelectFilter param="status" label="Status" options={STATUS_OPTIONS} />
          </TableToolbar>
        }
      />
      <Card className="gap-0 py-0">
        <EstimatesTable rows={rows} filtered={Boolean(params.q || status)} canCreate={canCreate} />
        <Pagination total={total} page={params.page} size={params.size} />
      </Card>
    </>
  );
}
