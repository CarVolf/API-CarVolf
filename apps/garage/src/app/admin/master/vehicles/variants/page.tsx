import type { Metadata } from "next";
import { RouteTabs } from "@/components/layout/route-tabs";
import { MasterTabs } from "@/features/platform/masters/master-tabs";
import { TabsRow } from "@/components/layout/tabs-row";
import { Pagination } from "@/components/data-table/pagination";
import { TableToolbar } from "@/components/data-table/table-toolbar";
import { UrlSelectFilter } from "@/components/data-table/url-select-filter";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@bms-carvolf/ui/card";
import { MASTER_STATUSES } from "@bms-carvolf/core/features/platform/masters/schemas";
import { optionChoices } from "@bms-carvolf/core/features/vehicles/options";
import { UrlComboboxFilter } from "@/features/platform/masters/ui-kit";
import { listVariants, VARIANT_SORT, vehicleMasterPickers, vehicleMasterStats } from "@bms-carvolf/core/features/platform/masters/vehicle-queries";
import { AddVehicleMasterButton, VariantsTable } from "@/features/platform/masters/vehicle-ui";
import { parseListParams } from "@bms-carvolf/core/lib/list-params";
import { requirePlatform } from "@bms-carvolf/core/server/auth/session";
import { VEHICLE_TABS, vehicleSummary } from "../tabs";
import { masterStatus } from "@bms-carvolf/core/config/status";
import { DeleteAllButton } from "@/features/platform/masters/delete-all-ui";
import { ImportButton } from "@/features/platform/masters/import-ui";

/** Imports run every row of a file in one server action (up to 2,000 rows). */
export const maxDuration = 300;

export const metadata: Metadata = { title: "Vehicle Variants" };

const str = (v: string | string[] | undefined) => (typeof v === "string" && v ? v : undefined);

export default async function VariantsPage({ searchParams }: PageProps<"/admin/master/vehicles/variants">) {
  await requirePlatform("vehicle_master");
  const sp = await searchParams;
  const params = parseListParams(sp, VARIANT_SORT);
  const filters = { makeId: str(sp.make), modelId: str(sp.model), fuel: str(sp.fuel), status: str(sp.status) };
  const [{ rows, total }, stats, pickers] = await Promise.all([listVariants(params, filters), vehicleMasterStats(), vehicleMasterPickers()]);
  const models = filters.makeId ? pickers.models.filter((m) => m.makeId === filters.makeId) : pickers.models;
  const modelId = models.some((m) => m.id === filters.modelId) ? filters.modelId : undefined;

  return (
    <>
      <PageHeader title="Vehicle Master" description={vehicleSummary(stats)} />
      <MasterTabs actions={<>
          <DeleteAllButton kind="variants" />
          <ImportButton kind="variants" />
          <AddVehicleMasterButton kind="variant" pickers={pickers} defaultParentId={modelId} />
        </>} />
      <TabsRow
        filters={
          <TableToolbar inline placeholder="Variant, model or manufacturer">
            <UrlComboboxFilter param="make" label="Manufacturer" resets={["model"]} options={pickers.makes.map((m) => ({ value: m.id, label: m.name }))} />
            <UrlComboboxFilter
              param="model"
              label="Model"
              options={models.map((m) => ({ value: m.id, label: filters.makeId ? m.name : `${m.makeName} ${m.name}` }))}
            />
            <UrlSelectFilter param="fuel" label="Fuel" options={optionChoices(pickers.fuels, filters.fuel)} />
            <UrlSelectFilter param="status" label="Status" options={MASTER_STATUSES.map((s) => ({ value: s, label: masterStatus[s].label }))} />
          </TableToolbar>
        }
      >
        <RouteTabs variant="segmented" tabs={VEHICLE_TABS} label="Vehicle master views" className="mb-0" />
      </TabsRow>
      <Card className="gap-0 py-0">
        <VariantsTable rows={rows} filtered={Boolean(params.q || filters.makeId || filters.modelId || filters.fuel || filters.status)} pickers={pickers} />
        <Pagination total={total} page={params.page} size={params.size} />
      </Card>
    </>
  );
}
