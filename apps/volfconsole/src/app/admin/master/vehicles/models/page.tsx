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
import { UrlComboboxFilter } from "@/features/platform/masters/ui-kit";
import { listModels, MODEL_SORT, vehicleMasterPickers, vehicleMasterStats } from "@bms-carvolf/core/features/platform/masters/vehicle-queries";
import { AddVehicleMasterButton, ModelsTable } from "@/features/platform/masters/vehicle-ui";
import { parseListParams } from "@bms-carvolf/core/lib/list-params";
import { requirePlatform } from "@bms-carvolf/core/server/auth/session";
import { VEHICLE_TABS, vehicleSummary } from "../tabs";
import { masterStatus } from "@bms-carvolf/core/config/status";
import { DeleteAllButton } from "@/features/platform/masters/delete-all-ui";
import { ImportButton } from "@/features/platform/masters/import-ui";

/** Imports run every row of a file in one server action (up to 2,000 rows). */
export const maxDuration = 300;

export const metadata: Metadata = { title: "Vehicle Models" };

const str = (v: string | string[] | undefined) => (typeof v === "string" && v ? v : undefined);

export default async function ModelsPage({ searchParams }: PageProps<"/admin/master/vehicles/models">) {
  await requirePlatform("vehicle_master");
  const sp = await searchParams;
  const params = parseListParams(sp, MODEL_SORT);
  const filters = { makeId: str(sp.make), status: str(sp.status) };
  const [{ rows, total }, stats, pickers] = await Promise.all([listModels(params, filters), vehicleMasterStats(), vehicleMasterPickers()]);
  const makeId = pickers.makes.some((m) => m.id === filters.makeId) ? filters.makeId : undefined;

  return (
    <>
      <PageHeader title="Vehicle Master" description={vehicleSummary(stats)} />
      <MasterTabs actions={<>
          <DeleteAllButton kind="models" />
          <ImportButton kind="models" />
          <AddVehicleMasterButton kind="model" pickers={pickers} defaultParentId={makeId} />
        </>} />
      <TabsRow
        filters={
          <TableToolbar inline placeholder="Model or manufacturer">
            <UrlComboboxFilter param="make" label="Manufacturer" options={pickers.makes.map((m) => ({ value: m.id, label: m.name }))} />
            <UrlSelectFilter param="status" label="Status" options={MASTER_STATUSES.map((s) => ({ value: s, label: masterStatus[s].label }))} />
          </TableToolbar>
        }
      >
        <RouteTabs variant="segmented" tabs={VEHICLE_TABS} label="Vehicle master views" className="mb-0" />
      </TabsRow>
      <Card className="gap-0 py-0">
        <ModelsTable rows={rows} filtered={Boolean(params.q || filters.makeId || filters.status)} pickers={pickers} />
        <Pagination total={total} page={params.page} size={params.size} />
      </Card>
    </>
  );
}
