import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Printer, X } from "lucide-react";
import { Pagination } from "@/components/data-table/pagination";
import { TableToolbar } from "@/components/data-table/table-toolbar";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/layout/stat-card";
import { ExportCsvButton } from "@/components/data-table/export-button";
import { Button } from "@/components/ui/button";
import { FilterChips } from "@/components/data-table/filter-chips";
import { QueryTabs } from "@/components/layout/query-tabs";
import { BarList } from "@/components/ui/bar-list";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { RWR_REASONS } from "@/config/checklists";
import { ListDetailWorkspace } from "@/components/layout/list-detail-workspace";
import { getRwrCase, listRwrCases, rwrStats } from "@/features/rwr/queries";
import { rwrHref } from "@/features/rwr/rwr-nav";
import { RwrPanel } from "@/features/rwr/rwr-panel";
import { RwrTable } from "@/features/rwr/rwr-table";
import { DEFAULT_RWR_PERIOD, DEFAULT_RWR_TAB, FOLLOW_UP_LABELS, parseRwrFilters, periodLabel, rwrFilterQuery, RWR_PERIODS, RWR_STAGE_LABELS, RWR_TABS } from "@/features/rwr/schemas";
import { can } from "@/lib/access";
import { parseListParams } from "@/lib/list-params";
import { requireModule } from "@/server/auth/session";
import { TabsRow } from "@/components/layout/tabs-row";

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
  const period = periodLabel(filters.period).toLowerCase();
  const tabCounts = stats.tabs(filters.reason);

  return (
    <>
      <PageHeader
        title="Return Without Repair"
        description={`Vehicles returned unrepaired at ${ctx.branch.name}: hand them back, follow up, and see why customers walk away.`}
      />

      <TabsRow
        className="mb-4"
        actions={
          canExport ? (
            <>
              <ExportCsvButton href="/rwr/export" params={new URLSearchParams(qs)} />
              <Button variant="secondary" nativeButton={false} render={<Link href={`/rwr/report${qs ? `?${qs}` : ""}`} />}>
                <Printer />
                Print Report
              </Button>
            </>
          ) : undefined
        }
      >
        <FilterChips
          param="period"
          label="Period"
          value={filters.period}
          defaultValue={DEFAULT_RWR_PERIOD}
          reset={["case"]}
          options={RWR_PERIODS.map((p) => ({ value: p.key, label: p.label }))}
        />
      </TabsRow>

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Total RWR" value={stats.total} hint={periodLabel(filters.period)} />
        <StatCard label="Awaiting Handover" value={stats.awaiting} />
        <StatCard label="Rejected Estimates" value={stats.rejectedEstimates} hint="Walked away at the estimate" />
        <StatCard label="Top Reason" value={stats.topReason ? RWR_REASONS[stats.topReason.reason] : "—"} hint={stats.topReason ? `${stats.topReason.count} of ${stats.total}` : undefined} />
      </div>

      <div className="mb-4 grid items-start gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Reasons</CardTitle>
            <CardDescription>Select a reason to filter</CardDescription>
          </CardHeader>
          <CardContent>
            <BarList
              label="Reasons"
              tone="neutral"
              total={stats.total}
              empty={`No returns in the ${period}.`}
              items={stats.byReason.map((r) => ({
                key: r.reason,
                label: RWR_REASONS[r.reason],
                value: r.count,
                selected: filters.reason === r.reason,
                href: rwrHref({ ...filters, reason: filters.reason === r.reason ? undefined : r.reason }),
              }))}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Where Customers Walk Away</CardTitle>
          </CardHeader>
          <CardContent>
            <BarList
              label="Where customers walk away"
              tone="neutral"
              total={stats.total}
              empty={`No returns in the ${period}.`}
              items={stats.byStage.map((s) => ({ key: s.stage, label: RWR_STAGE_LABELS[s.stage], value: s.count }))}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Follow-up Outcomes</CardTitle>
          </CardHeader>
          <CardContent>
            <BarList
              label="Follow-up outcomes"
              tone="neutral"
              total={stats.total}
              empty={`No returns in the ${period}.`}
              items={stats.byFollowUp.map((f) => ({ key: f.status, label: FOLLOW_UP_LABELS[f.status], value: f.count }))}
            />
          </CardContent>
        </Card>
      </div>

      <QueryTabs
        param="tab"
        label="Handover status"
        value={filters.tab}
        tabs={RWR_TABS.map((t) => ({ value: t.key, label: t.label, count: tabCounts[t.key] }))}
      />
      <ListDetailWorkspace
        param="case"
        label="Selected case"
        panelTitle={panel ? `RWR ${panel.job.jobNumber}` : null}
        panel={panel ? <RwrPanel data={panel} can={{ edit: can(ctx.access, "rwr", "edit"), checkIn: can(ctx.access, "check_in", "create") }} /> : null}
      >
        <Card className="gap-0 py-0">
          <TableToolbar placeholder="Job ID, customer, mobile or registration">
            {filters.reason && (
              <Button variant="secondary" size="small" nativeButton={false} render={<Link href={rwrHref({ ...filters, reason: undefined })} replace scroll={false} />}>
                Reason: {RWR_REASONS[filters.reason]}
                <X aria-label="Clear reason filter" />
              </Button>
            )}
          </TableToolbar>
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
