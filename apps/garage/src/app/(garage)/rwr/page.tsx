import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Printer } from "lucide-react";
import { Pagination } from "@/components/data-table/pagination";
import { TableToolbar } from "@/components/data-table/table-toolbar";
import { UrlSelectFilter } from "@/components/data-table/url-select-filter";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/layout/stat-card";
import { ExportCsvButton } from "@/components/data-table/export-button";
import { Button } from "@bms-carvolf/ui/button";
import { QueryTabs } from "@/components/layout/query-tabs";
import { Card } from "@bms-carvolf/ui/card";
import { RWR_REASONS } from "@bms-carvolf/core/config/checklists";
import { ListDetailWorkspace } from "@/components/layout/list-detail-workspace";
import { getRwrCase, listRwrCases, rwrStats } from "@bms-carvolf/core/features/rwr/queries";
import { RwrPanel } from "@/features/rwr/rwr-panel";
import { RwrTable } from "@/features/rwr/rwr-table";
import { DEFAULT_RWR_PERIOD, DEFAULT_RWR_TAB, parseRwrFilters, periodLabel, rwrFilterQuery, RWR_PERIODS, RWR_TABS } from "@bms-carvolf/core/features/rwr/schemas";
import { can } from "@bms-carvolf/authorization/access";
import { parseListParams } from "@bms-carvolf/core/lib/list-params";
import { requireModule } from "@bms-carvolf/core/server/auth/session";
import { PageTabs } from "@/components/layout/page-tabs";
import { TabsRow } from "@/components/layout/tabs-row";
import { NEW_TAB } from "@bms-carvolf/core/lib/new-tab";

export const metadata: Metadata = { title: "Return Without Repair" };

const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

export default async function RwrPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const ctx = await requireModule("rwr");
  await connection(); // the period and "3 days ago" are relative to now
  const sp = await searchParams;
  const filters = parseRwrFilters(sp);
  const params = parseListParams(sp);
  const g = ctx.garage.id;

  const [stats, { rows, total }, panel] = await Promise.all([
    rwrStats(g, ctx.branch.id, filters.period),
    listRwrCases(g, ctx.branch.id, filters, params),
    getRwrCase(g, ctx.branches.map((b) => b.id), str(sp.case)),
  ]);
  const canExport = can(ctx.access, "rwr", "export");
  const qs = rwrFilterQuery(filters);
  const tabCounts = stats.tabs(filters.reason);

  return (
    <>
      <PageHeader
        title="Return Without Repair"
        description="Vehicles returned unrepaired, and why."
      />

      <PageTabs
        label="Return without repair"
        tabs={[{ href: "/rwr", label: "RWR Cases" }]}
        actions={
          canExport ? (
            <>
              <ExportCsvButton href="/rwr/export" params={new URLSearchParams(qs)} />
              <Button variant="outline" asChild><Link href={`/rwr/report${qs ? `?${qs}` : ""}`} {...NEW_TAB}><Printer />Print Report</Link></Button>
            </>
          ) : undefined
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Total RWR" value={stats.total} hint={periodLabel(filters.period)} />
        <StatCard label="Awaiting Handover" value={stats.awaiting} />
        <StatCard label="Rejected Estimates" value={stats.rejectedEstimates} hint="Walked away at the estimate" />
        <StatCard label="Top Reason" value={stats.topReason ? RWR_REASONS[stats.topReason.reason] : "—"} hint={stats.topReason ? `${stats.topReason.count} of ${stats.total}` : undefined} />
      </div>

      <TabsRow
        filters={
          <TableToolbar inline placeholder="Job ID, customer, mobile or registration">
            <UrlSelectFilter
              param="period"
              label="Period"
              allLabel="All Time"
              reset={["case"]}
              options={RWR_PERIODS.filter((p) => p.key !== DEFAULT_RWR_PERIOD).map((p) => ({ value: p.key, label: `Last ${p.label}` }))}
            />
            <UrlSelectFilter
              param="reason"
              label="Reason"
              reset={["case"]}
              options={(Object.keys(RWR_REASONS) as (keyof typeof RWR_REASONS)[]).map((k) => ({ value: k, label: RWR_REASONS[k] }))}
            />
          </TableToolbar>
        }
      >
        <QueryTabs
          param="tab"
          label="Handover status"
          value={filters.tab}
          tabs={RWR_TABS.map((t) => ({ value: t.key, label: t.label, count: tabCounts[t.key] }))}
          className="mb-0"
        />
      </TabsRow>
      <ListDetailWorkspace
        param="case"
        label="Selected case"
        panelTitle={panel ? `RWR ${panel.job.jobNumber}` : null}
        panel={panel ? <RwrPanel data={panel} can={{ edit: can(ctx.access, "rwr", "edit"), checkIn: can(ctx.access, "check_in", "create") }} /> : null}
      >
        <Card className="gap-0 py-0">
          <RwrTable
            rows={rows}
            now={new Date().toISOString()}
            selectedId={panel?.case.id ?? null}
            filtered={Boolean(filters.q || filters.reason) || filters.tab !== DEFAULT_RWR_TAB || filters.period !== DEFAULT_RWR_PERIOD}
          />
          <Pagination total={total} page={params.page} size={params.size} />
        </Card>
      </ListDetailWorkspace>
    </>
  );
}
