import type { Metadata } from "next";
import { PageTabs } from "@/components/layout/page-tabs";
import { TabsRow } from "@/components/layout/tabs-row";
import { Pagination } from "@/components/data-table/pagination";
import { TableToolbar } from "@/components/data-table/table-toolbar";
import { UrlSelectFilter } from "@/components/data-table/url-select-filter";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/ui/card";
import { listStates, locationStats, STATE_SORT } from "@/features/platform/masters/location-queries";
import { AddLocationButton, StatesTable } from "@/features/platform/masters/location-ui";
import { parseListParams } from "@/lib/list-params";
import { requirePlatform } from "@/server/auth/session";
import { LOCATION_TABS, locationSummary } from "./tabs";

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
      <PageTabs
actions={<AddLocationButton kind="state" states={[]} />} tabs={LOCATION_TABS} label="Locations" />
      <TabsRow
        filters={
          <TableToolbar inline placeholder="Name, RTO code or GST code">
            <UrlSelectFilter param="kind" label="Type" options={[{ value: "state", label: "States" }, { value: "ut", label: "Union Territories" }]} />
          </TableToolbar>
        }
      />
      <Card className="gap-0 py-0">
        <StatesTable rows={rows} filtered={Boolean(params.q || kind)} />
        <Pagination total={total} page={params.page} size={params.size} />
      </Card>
    </>
  );
}
