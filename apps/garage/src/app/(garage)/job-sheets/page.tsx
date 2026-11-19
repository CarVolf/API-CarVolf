import type { Metadata } from "next";
import { ExportCsvButton } from "@/components/data-table/export-button";
import { Pagination } from "@/components/data-table/pagination";
import { TableToolbar } from "@/components/data-table/table-toolbar";
import { UrlSelectFilter } from "@/components/data-table/url-select-filter";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/layout/stat-card";
import { Card } from "@/components/ui/card";
import { JobSheetsTable } from "@/features/job-sheets/job-sheets-table";
import { QueryTabs } from "@/components/layout/query-tabs";
import { EngineerFilter } from "@/features/job-sheets/list-controls";
import { engineerOptions, hasAssignedSheets, JOB_SHEET_SORT, jobSheetStats, listJobSheets } from "@/features/job-sheets/queries";
import { DATE_FILTER_LABELS, DATE_FILTERS, JOB_SHEET_TAB_LABELS, JOB_SHEET_TABS, type JobSheetTab } from "@/features/job-sheets/schemas";
import { parseListParams } from "@/lib/list-params";
import { requireModule } from "@/server/auth/session";
import { SectionTabs } from "@/components/layout/section-tabs";
import { NewCheckInButton } from "@/features/check-in/new-check-in";
import { getVehicleOption } from "@/features/check-in/queries";
import { staffOptions } from "@/features/inspections/queries";
import { can } from "@/lib/access";
import { TabsRow } from "@/components/layout/tabs-row";

export const metadata: Metadata = { title: "Service Orders" };

const DATE_OPTIONS = DATE_FILTERS.map((d) => ({ value: d, label: DATE_FILTER_LABELS[d] }));

export default async function JobSheetsPage({ searchParams }: PageProps<"/job-sheets">) {
  const ctx = await requireModule("job_sheets");
  const sp = await searchParams;
  const params = parseListParams(sp, JOB_SHEET_SORT);
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  // Awaiting QC is a filter only for garages that use QC (Settings → Workflow).
  const qcOn = ctx.access.modules.includes("qc");
  const tabKeys = JOB_SHEET_TABS.filter((t) => qcOn || t !== "awaiting_qc");
  const tab: JobSheetTab = (tabKeys as readonly string[]).includes(str("tab") ?? "") ? (str("tab") as JobSheetTab) : "in_progress";
  const TABS = tabKeys.map((t) => ({ value: t, label: JOB_SHEET_TAB_LABELS[t] }));
  const status = str("status");
  const date = str("date");

  // People who are the engineer on an open sheet here start on My Jobs (from the staff link, not the role).
  const canCreate = can(ctx.access, "job_sheets", "create");
  const [assigned, engineers, stats, staff, prefill] = await Promise.all([
    hasAssignedSheets(),
    engineerOptions(),
    jobSheetStats(),
    canCreate ? staffOptions(ctx.garage.id) : Promise.resolve([]),
    canCreate ? getVehicleOption(ctx.garage.id, str("vehicle")) : Promise.resolve(null),
  ]);
  const engineer = str("engineer") ?? (assigned ? "me" : "all");
  const { rows, total } = await listJobSheets(params, { tab, status, engineer, date });
  const filtered = Boolean(params.q || status || date || engineer !== "all");

  return (
    <>
      <PageHeader
        title="Service Orders"
        description={`Repair work at ${ctx.branch.name}: services, parts, engineer and progress.`}
      />
      <TabsRow
        actions={
          <>
            <ExportCsvButton href="/job-sheets/export" params={{ ...sp, tab, engineer }} access={ctx.access} module="job_sheets" />
            {canCreate && (
              <NewCheckInButton
                mode="service_order"
                staff={staff}
                prefill={prefill}
                defaultAdvisorId={ctx.staff.id}
                defaultOpen={str("new") === "1"}
                can={{ createCustomer: can(ctx.access, "customers", "create"), createVehicle: can(ctx.access, "vehicles", "create") }}
              />
            )}
          </>
        }
      >
        <SectionTabs entry="service_order" access={ctx.access} label="Service Orders" className="mb-0" />
      </TabsRow>
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Active" value={stats.active} />
        <StatCard label="Completed Today" value={stats.completedToday} />
        <StatCard label="Overdue" value={stats.overdue} hint="Expected delivery has passed" />
        <StatCard label="Awaiting Parts" value={stats.awaitingParts} />
      </div>
      <QueryTabs param="tab" label="Service Order status" tabs={TABS} value={tab} />
      <Card className="gap-0 py-0">
        <TableToolbar placeholder="WO number, Job ID, registration or customer">
          <EngineerFilter value={engineer} options={engineers} showMine />
          <UrlSelectFilter param="date" label="Opened" options={DATE_OPTIONS} />
        </TableToolbar>
        <JobSheetsTable rows={rows} filtered={filtered} mine={engineer === "me"} canCreate={canCreate} />
        <Pagination total={total} page={params.page} size={params.size} />
      </Card>
    </>
  );
}
