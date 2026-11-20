import type { Metadata } from "next";
import { Pagination } from "@/components/data-table/pagination";
import { TableToolbar } from "@/components/data-table/table-toolbar";
import { UrlSelectFilter } from "@/components/data-table/url-select-filter";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/layout/stat-card";
import { Card } from "@/components/ui/card";
import { inspectionStatus } from "@/config/status";
import { InspectionsTable } from "@/features/inspections/inspections-table";
import { INSPECTION_SORT, INSPECTION_STATUSES, inspectionStats, listInspections } from "@/features/inspections/queries";
import { parseListParams } from "@/lib/list-params";
import { requireModule } from "@/server/auth/session";
import { SectionTabs } from "@/components/layout/section-tabs";

export const metadata: Metadata = { title: "Inspections" };

export default async function InspectionsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const ctx = await requireModule("inspections");
  const sp = await searchParams;
  const params = parseListParams(sp, INSPECTION_SORT);
  const status = typeof sp.status === "string" ? sp.status : undefined;
  const [{ rows, total }, stats] = await Promise.all([
    listInspections(ctx.garage.id, ctx.branch.id, params, { status }),
    inspectionStats(ctx.garage.id, ctx.branch.id),
  ]);

  return (
    <>
      <PageHeader title="Inspections" description={`Checklists at ${ctx.branch.name}. Completing one opens the job sheet.`} />
      <SectionTabs entry="service_order" access={ctx.access} label="Service Orders" />
      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-3">
        <StatCard label="Pending" value={stats.pending} />
        <StatCard label="Completed Today" value={stats.completedToday} />
        <StatCard label="Issues Flagged" value={stats.issues} hint="On pending and today's inspections" />
      </div>
      <Card className="gap-0 py-0">
        <TableToolbar placeholder="Inspection no., Job ID, customer or registration">
          <UrlSelectFilter param="status" label="Status" options={INSPECTION_STATUSES.map((s) => ({ value: s, label: inspectionStatus[s].label }))} />
        </TableToolbar>
        <InspectionsTable rows={rows} filtered={Boolean(params.q || status)} />
        <Pagination total={total} page={params.page} size={params.size} />
      </Card>
    </>
  );
}
