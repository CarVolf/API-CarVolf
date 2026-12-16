import type { Metadata } from "next";
import { RouteTabs } from "@/components/layout/route-tabs";
import { MasterTabs } from "@/features/platform/masters/master-tabs";
import { TabsRow } from "@/components/layout/tabs-row";
import { Pagination } from "@/components/data-table/pagination";
import { TableToolbar } from "@/components/data-table/table-toolbar";
import { UrlSelectFilter } from "@/components/data-table/url-select-filter";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@bms-carvolf/ui/card";
import { listStates, locationStats, STATE_SORT } from "@bms-carvolf/core/features/platform/masters/location-queries";
import { AddLocationButton, StatesTable } from "@/features/platform/masters/location-ui";
import { parseListParams } from "@bms-carvolf/core/lib/list-params";
import { requirePlatform } from "@bms-carvolf/core/server/auth/session";
import { LOCATION_TABS, locationSummary } from "./tabs";
import { DeleteAllButton } from "@/features/platform/masters/delete-all-ui";
import { ImportButton } from "@/features/platform/masters/import-ui";

/** Imports run every row of a file in one server action (up to 2,000 rows). */
export const maxDuration = 300;

export const metadata: Metadata = { title: "Locations" };

export default async function StatesPage({ searchParams }: PageProps<"/admin/master/locations">) {
  await requirePlatform("locations");
  const sp = await searchParams;
  const params = parseListParams(sp, STATE_SORT);
  const kind = typeof sp.kind === "string" ? sp.kind : undefined;
  const [{ rows, total }, stats] = await Promise.all([listStates(params, { kind }), locationStats()]);

  return (
    <>
      <PageHeader title="Locations" description={locationSummary(stats)} />
      <MasterTabs actions={<>
          <DeleteAllButton kind="states" />
          <ImportButton kind="states" />
          <AddLocationButton kind="state" states={[]} />
        </>} />
      <TabsRow
        filters={
          <TableToolbar inline placeholder="Name, RTO code or GST code">
            <UrlSelectFilter param="kind" label="Type" options={[{ value: "state", label: "States" }, { value: "ut", label: "Union Territories" }]} />
          </TableToolbar>
        }
      >
        <RouteTabs variant="segmented" tabs={LOCATION_TABS} label="Locations views" className="mb-0" />
      </TabsRow>
      <Card className="gap-0 py-0">
        <StatesTable rows={rows} filtered={Boolean(params.q || kind)} />
        <Pagination total={total} page={params.page} size={params.size} />
      </Card>
    </>
  );
}
