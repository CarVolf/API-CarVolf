import type { Metadata } from "next";
import { RouteTabs } from "@/components/layout/route-tabs";
import { PartInventoryTabs } from "@/features/platform/masters/master-tabs";
import { TabsRow } from "@/components/layout/tabs-row";
import { Pagination } from "@/components/data-table/pagination";
import { TableToolbar } from "@/components/data-table/table-toolbar";
import { UrlSelectFilter } from "@/components/data-table/url-select-filter";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@bms-carvolf/ui/card";
import { listPartBrands, PART_BRAND_SORT, partsMasterStats } from "@bms-carvolf/core/features/platform/masters/parts-queries";
import { AddPartsMasterButton, PartBrandsTable } from "@/features/platform/masters/parts-ui";
import { parseListParams } from "@bms-carvolf/core/lib/list-params";
import { requirePlatform } from "@bms-carvolf/core/server/auth/session";
import { PARTS_TABS, partsSummary } from "../tabs";
import { DeleteAllButton } from "@/features/platform/masters/delete-all-ui";
import { ImportButton } from "@/features/platform/masters/import-ui";

/** Imports run every row of a file in one server action (up to 2,000 rows). */
export const maxDuration = 300;

export const metadata: Metadata = { title: "Part Brands" };

export default async function PartBrandsPage({ searchParams }: PageProps<"/admin/master/parts/brands">) {
  await requirePlatform("parts_master");
  const sp = await searchParams;
  const params = parseListParams(sp, PART_BRAND_SORT);
  const oem = typeof sp.type === "string" ? sp.type : undefined;
  const [{ rows, total }, stats] = await Promise.all([listPartBrands(params, { oem }), partsMasterStats()]);
  return (
    <>
      <PageHeader title="Parts Master" description={partsSummary(stats)} />
      <PartInventoryTabs actions={<>
          <DeleteAllButton kind="partBrands" />
          <ImportButton kind="partBrands" />
          <AddPartsMasterButton kind="brand" />
        </>} />
      <TabsRow
        filters={
          <TableToolbar inline placeholder="Brand name">
            <UrlSelectFilter param="type" label="Type" options={[{ value: "oem", label: "OEM" }, { value: "aftermarket", label: "Aftermarket" }]} />
          </TableToolbar>
        }
      >
        <RouteTabs variant="segmented" tabs={PARTS_TABS} label="Parts master views" className="mb-0" />
      </TabsRow>
      <Card className="gap-0 py-0">
        <PartBrandsTable rows={rows} filtered={Boolean(params.q || oem)} />
        <Pagination total={total} page={params.page} size={params.size} />
      </Card>
    </>
  );
}
