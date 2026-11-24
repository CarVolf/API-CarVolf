import type { Metadata } from "next";
import { RouteTabs } from "@/components/layout/route-tabs";
import { MasterTabs } from "@/features/platform/masters/master-tabs";
import { TabsRow } from "@/components/layout/tabs-row";
import { Pagination } from "@/components/data-table/pagination";
import { TableToolbar } from "@/components/data-table/table-toolbar";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/ui/card";
import { listPlanColumns, listPlanMatrix, listServiceCategories } from "@/features/platform/masters/service-queries";
import { PlanMatrix } from "@/features/platform/masters/service-ui";
import { UrlComboboxFilter } from "@/features/platform/masters/ui-kit";
import { parseListParams } from "@/lib/list-params";
import { requirePlatform } from "@/server/auth/session";
import { SERVICE_TABS } from "../tabs";

export const metadata: Metadata = { title: "Plan Availability" };

const str = (v: string | string[] | undefined) => (typeof v === "string" && v ? v : undefined);

export default async function PlanAvailabilityPage({ searchParams }: PageProps<"/admin/master/services/plans">) {
  await requirePlatform("service_master");
  const sp = await searchParams;
  const params = parseListParams(sp);
  const [categories, plans] = await Promise.all([listServiceCategories(), listPlanColumns()]);
  const categoryId = categories.some((c) => c.id === str(sp.category)) ? str(sp.category) : undefined;
  const { rows, total } = await listPlanMatrix(params, { categoryId });

  return (
    <>
      <PageHeader title="Service Master" description="Services each plan includes by default." />
      <MasterTabs />
      <TabsRow
        filters={
          <TableToolbar inline placeholder="Service name or SAC">
            <UrlComboboxFilter param="category" label="Category" options={categories.map((c) => ({ value: c.id, label: c.name }))} />
          </TableToolbar>
        }
      >
        <RouteTabs variant="segmented" tabs={SERVICE_TABS} label="Service master views" className="mb-0" />
      </TabsRow>
      <Card className="gap-0 py-0">
        <PlanMatrix rows={rows} plans={plans} filtered={Boolean(params.q || categoryId)} />
        <Pagination total={total} page={params.page} size={params.size} />
      </Card>
    </>
  );
}
