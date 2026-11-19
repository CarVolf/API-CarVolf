import type { Metadata } from "next";
import { TabsRow } from "@/components/layout/tabs-row";
import { Pagination } from "@/components/data-table/pagination";
import { TableToolbar } from "@/components/data-table/table-toolbar";
import { UrlSelectFilter } from "@/components/data-table/url-select-filter";
import { PageHeader } from "@/components/layout/page-header";
import { RouteTabs } from "@/components/layout/route-tabs";
import { Card } from "@/components/ui/card";
import { MASTER_STATUSES } from "@/features/platform/masters/schemas";
import { listServiceCategories, listServices, SERVICE_SORT } from "@/features/platform/masters/service-queries";
import { AddServiceButton, CategoryPanel, ServicesTable } from "@/features/platform/masters/service-ui";
import { parseListParams } from "@/lib/list-params";
import { requirePlatform } from "@/server/auth/session";
import { SERVICE_TABS } from "./tabs";
import { masterStatus } from "@/config/status";

export const metadata: Metadata = { title: "Service Master" };

const str = (v: string | string[] | undefined) => (typeof v === "string" && v ? v : undefined);

export default async function ServiceMasterPage({ searchParams }: PageProps<"/admin/master/services">) {
  await requirePlatform("service_master");
  const sp = await searchParams;
  const params = parseListParams(sp, SERVICE_SORT);
  const categories = await listServiceCategories();
  const categoryId = categories.some((c) => c.id === str(sp.category)) ? str(sp.category) : undefined;
  const filters = { categoryId, status: str(sp.status) };
  const { rows, total } = await listServices(params, filters);

  return (
    <>
      <PageHeader
        title="Service Master"
        description="Default price, time and GST for each service. Garages copy these and may change their own."
      />
      <TabsRow actions={<AddServiceButton categories={categories} defaultCategoryId={categoryId} />}>
        <RouteTabs label="Service master" tabs={SERVICE_TABS} className="mb-0" />
      </TabsRow>
      <div className="grid items-start gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
        <Card size="sm" className="px-2">
          <CategoryPanel categories={categories} activeId={categoryId} />
        </Card>
        <Card className="gap-0 py-0">
          <TableToolbar placeholder="Service name or SAC">
            <UrlSelectFilter param="status" label="Status" options={MASTER_STATUSES.map((s) => ({ value: s, label: masterStatus[s].label }))} />
          </TableToolbar>
          <ServicesTable rows={rows} filtered={Boolean(params.q || filters.status)} categories={categories} />
          <Pagination total={total} page={params.page} size={params.size} />
        </Card>
      </div>
    </>
  );
}
