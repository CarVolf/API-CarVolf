import type { Metadata } from "next";
import { PageTabs } from "@/components/layout/page-tabs";
import { TabsRow } from "@/components/layout/tabs-row";
import { Pagination } from "@/components/data-table/pagination";
import { TableToolbar } from "@/components/data-table/table-toolbar";
import { UrlSelectFilter } from "@/components/data-table/url-select-filter";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@bms-carvolf/ui/card";
import { MASTER_STATUSES } from "@/features/platform/masters/schemas";
import { optionChoices } from "@/features/vehicles/options";
import { listMakes, MAKE_SORT, vehicleMasterPickers, vehicleMasterStats } from "@/features/platform/masters/vehicle-queries";
import { AddVehicleMasterButton, MakesTable } from "@/features/platform/masters/vehicle-ui";
import { parseListParams } from "@/lib/list-params";
import { requirePlatform } from "@/server/auth/session";
import { VEHICLE_TABS, vehicleSummary } from "./tabs";
import { masterStatus } from "@/config/status";

export const metadata: Metadata = { title: "Vehicle Master" };

const str = (v: string | string[] | undefined) => (typeof v === "string" && v ? v : undefined);

export default async function ManufacturersPage({ searchParams }: PageProps<"/admin/master/vehicles">) {
  await requirePlatform("vehicle_master");
  const sp = await searchParams;
  const params = parseListParams(sp, MAKE_SORT);
  const filters = { segment: str(sp.segment), status: str(sp.status) };
  const [{ rows, total }, stats, pickers] = await Promise.all([listMakes(params, filters), vehicleMasterStats(), vehicleMasterPickers()]);

  return (
    <>
      <PageHeader title="Vehicle Master" description={vehicleSummary(stats)} />
      <PageTabs
actions={<AddVehicleMasterButton kind="make" pickers={pickers} />} tabs={VEHICLE_TABS} label="Vehicle master" />
      <TabsRow
        filters={
          <TableToolbar inline placeholder="Manufacturer or country">
            <UrlSelectFilter param="segment" label="Segment" options={optionChoices(pickers.segments, filters.segment)} />
            <UrlSelectFilter param="status" label="Status" options={MASTER_STATUSES.map((s) => ({ value: s, label: masterStatus[s].label }))} />
          </TableToolbar>
        }
      />
      <Card className="gap-0 py-0">
        <MakesTable rows={rows} pickers={pickers} filtered={Boolean(params.q || filters.segment || filters.status)} />
        <Pagination total={total} page={params.page} size={params.size} />
      </Card>
    </>
  );
}
