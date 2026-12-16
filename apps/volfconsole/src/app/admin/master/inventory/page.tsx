import type { Metadata } from "next";
import { PartInventoryTabs } from "@/features/platform/masters/master-tabs";
import { TabsRow } from "@/components/layout/tabs-row";
import { Pagination } from "@/components/data-table/pagination";
import { TableToolbar } from "@/components/data-table/table-toolbar";
import { UrlSelectFilter } from "@/components/data-table/url-select-filter";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@bms-carvolf/ui/card";
import { formatNumber } from "@bms-carvolf/utils/format";
import { INVENTORY_SORT, inventoryFormOptions, inventoryMasterStats, listInventoryItems, type InventoryFilters } from "@bms-carvolf/core/features/platform/masters/inventory-queries";
import { AddInventoryItemButton, INVENTORY_TYPE_LABELS, InventoryItemsTable } from "@/features/platform/masters/inventory-ui";
import { INVENTORY_TYPES } from "@bms-carvolf/core/features/platform/masters/schemas";
import { parseListParams } from "@bms-carvolf/core/lib/list-params";
import { requirePlatform } from "@bms-carvolf/core/server/auth/session";
import { DeleteAllButton } from "@/features/platform/masters/delete-all-ui";
import { ImportButton } from "@/features/platform/masters/import-ui";

/** Imports run every row of a file in one server action (up to 2,000 rows). */
export const maxDuration = 300;

export const metadata: Metadata = { title: "Inventory Master" };

const str = (v: string | string[] | undefined) => (typeof v === "string" && v ? v : undefined);

export default async function InventoryMasterPage({ searchParams }: PageProps<"/admin/master/inventory">) {
  await requirePlatform("parts_master");
  const sp = await searchParams;
  const params = parseListParams(sp, INVENTORY_SORT);
  const filters: InventoryFilters = { category: str(sp.category), type: str(sp.type), status: str(sp.status) };
  const [{ rows, total }, stats, options] = await Promise.all([listInventoryItems(params, filters), inventoryMasterStats(), inventoryFormOptions()]);
  return (
    <>
      <PageHeader
        title="Inventory Master"
        description={`${formatNumber(stats.items)} items (${formatNumber(stats.active)} active) · imported by ${formatNumber(stats.garages)} ${stats.garages === 1 ? "garage" : "garages"}. Garages import active items into their Parts Catalogue and set their own price and stock.`}
      />
      <PartInventoryTabs actions={<>
          <DeleteAllButton kind="inventory" />
          <ImportButton kind="inventory" />
          <AddInventoryItemButton options={options} />
        </>} />
      <TabsRow
        filters={
          <TableToolbar inline placeholder="Part number, name, brand or HSN">
            <UrlSelectFilter param="category" label="Category" options={options.categories.map((c) => ({ value: c.id, label: c.name }))} />
            <UrlSelectFilter param="type" label="Type" options={INVENTORY_TYPES.map((t) => ({ value: t, label: INVENTORY_TYPE_LABELS[t] }))} />
            <UrlSelectFilter param="status" label="Status" options={[{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }]} />
          </TableToolbar>
        }
      />
      <Card className="gap-0 py-0">
        <InventoryItemsTable rows={rows} options={options} filtered={Boolean(params.q || Object.values(filters).some(Boolean))} />
        <Pagination total={total} page={params.page} size={params.size} />
      </Card>
    </>
  );
}
