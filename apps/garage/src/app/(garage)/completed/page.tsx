import type { Metadata } from "next";
import { connection } from "next/server";
import { ExportCsvButton } from "@/components/data-table/export-button";
import { Pagination } from "@/components/data-table/pagination";
import { TableToolbar } from "@/components/data-table/table-toolbar";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/layout/stat-card";
import { Card } from "@/components/ui/card";
import { CompletedFilters } from "@/features/completed/completed-filters";
import { CompletedTable } from "@/features/completed/completed-table";
import { completedFilterOptions, completedStats, listCompleted } from "@/features/completed/queries";
import { completedFilterQuery, currentYearIST, parseCompletedFilters } from "@/features/completed/schemas";
import { formatINR, formatNumber } from "@/lib/format";
import { parseListParams } from "@/lib/list-params";
import { requireModule } from "@/server/auth/session";
import { SectionTabs } from "@/components/layout/section-tabs";
import { TabsRow } from "@/components/layout/tabs-row";

export const metadata: Metadata = { title: "Completed Services" };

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
        title="Completed Services"
        description={`Vehicles delivered from ${ctx.branch.name}, with what was billed and what is still due.`}
      />
      {/* One row: section tabs, then the filters and Export facing them (design system → TabsRow).
          Four filters need the width: below 1280px they wrap under the tabs instead of hiding them. */}
      <TabsRow
        className="md:flex-col md:items-stretch xl:flex-row xl:items-center"
        actions={
          <>
            <CompletedFilters years={options.years} currentYear={year} services={options.services} technicians={options.technicians} />
            <ExportCsvButton href="/completed/export" params={new URLSearchParams(qs)} access={ctx.access} module="completed" />
          </>
        }
      >
        <SectionTabs entry="service_order" access={ctx.access} label="Service Orders" className="mb-0" />
      </TabsRow>
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label={`Completed (${period})`} value={stats.completed} />
        <StatCard label="Revenue" value={formatINR(stats.revenue / 100)} hint="Issued invoices on these jobs" />
        <StatCard
          label="Top Visiting Customer"
          value={stats.topVisitor?.name ?? "—"}
          hint={stats.topVisitor ? `${formatNumber(stats.topVisitor.visits)} ${stats.topVisitor.visits === 1 ? "visit" : "visits"}` : undefined}
        />
        <StatCard label="Top Spending Customer" value={stats.topSpender?.name ?? "—"} hint={stats.topSpender ? formatINR(stats.topSpender.spent / 100) : undefined} />
      </div>
      <Card className="gap-0 py-0">
        <TableToolbar placeholder="Job ID, customer, mobile or registration" />
        <CompletedTable rows={rows} filtered={Boolean(filters.q || filters.service || filters.technician || filters.payment) || filters.year !== null} />
        <Pagination total={total} page={params.page} size={params.size} />
      </Card>
    </>
  );
}
