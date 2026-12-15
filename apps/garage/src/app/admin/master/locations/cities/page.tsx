import type { Metadata } from "next";
import { RouteTabs } from "@/components/layout/route-tabs";
import { MasterTabs } from "@/features/platform/masters/master-tabs";
import { TabsRow } from "@/components/layout/tabs-row";
import { Pagination } from "@/components/data-table/pagination";
import { TableToolbar } from "@/components/data-table/table-toolbar";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@bms-carvolf/ui/card";
import { CITY_SORT, listCities, locationStats, statePicker } from "@bms-carvolf/core/features/platform/masters/location-queries";
import { AddLocationButton, CitiesTable } from "@/features/platform/masters/location-ui";
import { UrlComboboxFilter } from "@/features/platform/masters/ui-kit";
import { parseListParams } from "@bms-carvolf/core/lib/list-params";
import { requirePlatform } from "@bms-carvolf/core/server/auth/session";
import { LOCATION_TABS, locationSummary } from "../tabs";
import { DeleteAllButton } from "@/features/platform/masters/delete-all-ui";
import { ImportButton } from "@/features/platform/masters/import-ui";

/** Imports run every row of a file in one server action (up to 2,000 rows). */
export const maxDuration = 300;

export const metadata: Metadata = { title: "Cities" };

export default async function CitiesPage({ searchParams }: PageProps<"/admin/master/locations/cities">) {
  await requirePlatform("locations");
  const sp = await searchParams;
  const params = parseListParams(sp, CITY_SORT);
  const stateParam = typeof sp.state === "string" ? sp.state : undefined;
  const [states, stats] = await Promise.all([statePicker(), locationStats()]);
  const stateId = states.some((s) => s.id === stateParam) ? stateParam : undefined;
  const { rows, total } = await listCities(params, { stateId });

  return (
    <>
      <PageHeader title="Locations" description={locationSummary(stats)} />
      <MasterTabs actions={<>
          <DeleteAllButton kind="cities" />
          <ImportButton kind="cities" />
          <AddLocationButton kind="city" states={states} defaultStateId={stateId} />
        </>} />
      <TabsRow
        filters={
          <TableToolbar inline placeholder="City name">
            <UrlComboboxFilter param="state" label="State" options={states.map((s) => ({ value: s.id, label: s.name }))} />
          </TableToolbar>
        }
      >
        <RouteTabs variant="segmented" tabs={LOCATION_TABS} label="Locations views" className="mb-0" />
      </TabsRow>
      <Card className="gap-0 py-0">
        <CitiesTable rows={rows} filtered={Boolean(params.q || stateId)} states={states} />
        <Pagination total={total} page={params.page} size={params.size} />
      </Card>
    </>
  );
}
