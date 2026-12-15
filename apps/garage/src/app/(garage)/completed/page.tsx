import type { Metadata } from "next";
import { PageTabs } from "@/components/layout/page-tabs";
import { TabsRow } from "@/components/layout/tabs-row";
import { connection } from "next/server";
import { ExportCsvButton } from "@/components/data-table/export-button";
import { Pagination } from "@/components/data-table/pagination";
import { TableToolbar } from "@/components/data-table/table-toolbar";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/layout/stat-card";
import { Card } from "@bms-carvolf/ui/card";
import { CompletedFilters } from "@/features/completed/completed-filters";
import { CompletedTable } from "@/features/completed/completed-table";
import { completedFilterOptions, completedStats, listCompleted } from "@bms-carvolf/core/features/completed/queries";
import { completedFilterQuery, currentYearIST, parseCompletedFilters } from "@bms-carvolf/core/features/completed/schemas";
import { formatINR, formatNumber } from "@bms-carvolf/utils/format";
import { parseListParams } from "@bms-carvolf/core/lib/list-params";
import { requireModule } from "@bms-carvolf/core/server/auth/session";

export const metadata: Metadata = { title: "Completed Jobs" };

export default async function CompletedPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const ctx = await requireModule("completed");
  await connection(); // the default year and overdue balances depend on today
  const sp = await searchParams;
  const now = new Date();
  const filters = parseCompletedFilters(sp, now);
  const params = parseListParams(sp);
  const year = currentYearIST(now);
  const g = ctx.garage.id;

  const [stats, { rows, total }, options] = await Promise.all([
    completedStats(g, ctx.branch.id, filters),
    listCompleted(g, ctx.branch.id, filters, params),
    completedFilterOptions(g, ctx.branch.id, year),
  ]);
  const qs = completedFilterQuery(filters, now);
  const period = filters.year === null ? "All Years" : String(filters.year);

  return (
    <>
      <PageHeader
        title="Completed Jobs"
        description="Delivered vehicles, billed and still due."
      />
      <PageTabs
        actions={<ExportCsvButton href="/completed/export" params={new URLSearchParams(qs)} access={ctx.access} module="completed" />}
        section="service_order"
        access={ctx.access}
        label="Job Cards"
      />
      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label={`Completed (${period})`} value={stats.completed} />
        <StatCard label="Revenue" value={formatINR(stats.revenue / 100)} hint="Issued invoices on these jobs" />
        <StatCard
          label="Top Visiting Customer"
          value={stats.topVisitor?.name ?? "—"}
          hint={stats.topVisitor ? `${formatNumber(stats.topVisitor.visits)} ${stats.topVisitor.visits === 1 ? "visit" : "visits"}` : undefined}
        />
        <StatCard label="Top Spending Customer" value={stats.topSpender?.name ?? "—"} hint={stats.topSpender ? formatINR(stats.topSpender.spent / 100) : undefined} />
      </div>
      <TabsRow
        filters={
          <TableToolbar inline placeholder="Job ID, customer, mobile or registration">
            <CompletedFilters years={options.years} currentYear={year} technicians={options.technicians} />
          </TableToolbar>
        }
      />
      <Card className="gap-0 py-0">
        <CompletedTable rows={rows} filtered={Boolean(filters.q || filters.technician || filters.payment) || filters.year !== null} />
        <Pagination total={total} page={params.page} size={params.size} />
      </Card>
    </>
  );
}
