import type { Metadata } from "next";
import { TabsRow } from "@/components/layout/tabs-row";
import { Pagination } from "@/components/data-table/pagination";
import { TableToolbar } from "@/components/data-table/table-toolbar";
import { PageHeader } from "@/components/layout/page-header";
import { RouteTabs } from "@/components/layout/route-tabs";
import { Card } from "@/components/ui/card";
import { listPartCategories, PART_CATEGORY_SORT, partsMasterStats } from "@/features/platform/masters/parts-queries";
import { AddPartsMasterButton, PartCategoriesTable } from "@/features/platform/masters/parts-ui";
import { parseListParams } from "@/lib/list-params";
import { requirePlatform } from "@/server/auth/session";
import { PARTS_TABS, partsSummary } from "./tabs";

export const metadata: Metadata = { title: "Parts Master" };

export default async function PartCategoriesPage({ searchParams }: PageProps<"/admin/master/parts">) {
  await requirePlatform("parts_master");
  const params = parseListParams(await searchParams, PART_CATEGORY_SORT);
  const [{ rows, total }, stats] = await Promise.all([listPartCategories(params), partsMasterStats()]);
  return (
    <>
      <PageHeader title="Parts Master" description={partsSummary(stats)} />
      <TabsRow actions={<AddPartsMasterButton kind="category" />}>
        <RouteTabs label="Parts master" tabs={PARTS_TABS} className="mb-0" />
      </TabsRow>
      <Card className="gap-0 py-0">
        <TableToolbar placeholder="Category name or HSN" />
        <PartCategoriesTable rows={rows} filtered={Boolean(params.q)} />
        <Pagination total={total} page={params.page} size={params.size} />
      </Card>
    </>
  );
}
