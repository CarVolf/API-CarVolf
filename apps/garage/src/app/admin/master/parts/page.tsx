import type { Metadata } from "next";
import { RouteTabs } from "@/components/layout/route-tabs";
import { PartInventoryTabs } from "@/features/platform/masters/master-tabs";
import { TabsRow } from "@/components/layout/tabs-row";
import { Pagination } from "@/components/data-table/pagination";
import { TableToolbar } from "@/components/data-table/table-toolbar";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@bms-carvolf/ui/card";
import { listPartCategories, PART_CATEGORY_SORT, partsMasterStats } from "@bms-carvolf/core/features/platform/masters/parts-queries";
import { AddPartsMasterButton, PartCategoriesTable } from "@/features/platform/masters/parts-ui";
import { parseListParams } from "@bms-carvolf/core/lib/list-params";
import { requirePlatform } from "@bms-carvolf/core/server/auth/session";
import { PARTS_TABS, partsSummary } from "./tabs";
import { DeleteAllButton } from "@/features/platform/masters/delete-all-ui";
import { ImportButton } from "@/features/platform/masters/import-ui";

/** Imports run every row of a file in one server action (up to 2,000 rows). */
export const maxDuration = 300;

export const metadata: Metadata = { title: "Parts Master" };

export default async function PartCategoriesPage({ searchParams }: PageProps<"/admin/master/parts">) {
  await requirePlatform("parts_master");
  const params = parseListParams(await searchParams, PART_CATEGORY_SORT);
  const [{ rows, total }, stats] = await Promise.all([listPartCategories(params), partsMasterStats()]);
  return (
    <>
      <PageHeader title="Parts Master" description={partsSummary(stats)} />
      <PartInventoryTabs actions={<>
          <DeleteAllButton kind="partCategories" />
          <ImportButton kind="partCategories" />
          <AddPartsMasterButton kind="category" />
        </>} />
      <TabsRow
        filters={
          <TableToolbar inline placeholder="Category name or HSN" />
        }
      >
        <RouteTabs variant="segmented" tabs={PARTS_TABS} label="Parts master views" className="mb-0" />
      </TabsRow>
      <Card className="gap-0 py-0">
        <PartCategoriesTable rows={rows} filtered={Boolean(params.q)} />
        <Pagination total={total} page={params.page} size={params.size} />
      </Card>
    </>
  );
}
