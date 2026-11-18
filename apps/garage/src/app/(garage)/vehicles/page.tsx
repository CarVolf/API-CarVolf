import type { Metadata } from "next";
import { ExportCsvButton } from "@/components/data-table/export-button";
import { Pagination } from "@/components/data-table/pagination";
import { TableToolbar } from "@/components/data-table/table-toolbar";
import { UrlSelectFilter } from "@/components/data-table/url-select-filter";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/layout/stat-card";
import { Card } from "@/components/ui/card";
import { AddVehicleButton } from "@/features/vehicles/vehicle-actions-bar";
import { VehiclesTable } from "@/features/vehicles/vehicles-table";
import { listVehicles, VEHICLE_SORT, vehicleStats } from "@/features/vehicles/queries";
import { FUEL_LABELS, FUELS, VEHICLE_STATUSES } from "@/features/vehicles/schemas";
import { can } from "@/lib/access";
import { parseListParams } from "@/lib/list-params";
import { requireModule } from "@/server/auth/session";
import { vehicleStatus } from "@/config/status";
import { SectionTabs } from "@/components/layout/section-tabs";

export const metadata: Metadata = { title: "Vehicles" };

export default async function VehiclesPage({ searchParams }: PageProps<"/vehicles">) {
  const ctx = await requireModule("vehicles");
  const sp = await searchParams;
  const params = parseListParams(sp, VEHICLE_SORT);
  const fuel = typeof sp.fuel === "string" ? sp.fuel : undefined;
  const status = typeof sp.status === "string" ? sp.status : undefined;
  const [{ rows, total }, stats] = await Promise.all([listVehicles(params, { fuel, status }), vehicleStats()]);
  const canCreate = can(ctx.access, "vehicles", "create");

  return (
    <>
      <PageHeader
        title="Vehicles"
        description="Every vehicle registered with this garage, with its owner and service status."
        actions={
          <>
            <ExportCsvButton href="/vehicles/export" params={sp} access={ctx.access} module="vehicles" />
            {canCreate && <AddVehicleButton />}
          </>
        }
      />
      <SectionTabs entry="records" access={ctx.access} label="Vehicles & Customers" />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Total Vehicles" value={stats.total} />
        <StatCard label="In Workshop" value={stats.inWorkshop} />
        <StatCard label="Insurance Due" value={stats.insuranceDue} hint="Expired or due within 30 days" />
        <StatCard label="PUC Due" value={stats.pucDue} hint="Expired or due within 30 days" />
      </div>
      <Card className="gap-0 py-0">
        <TableToolbar placeholder="Registration, make, model, owner or mobile">
          <UrlSelectFilter param="fuel" label="Fuel" options={FUELS.map((f) => ({ value: f, label: FUEL_LABELS[f] }))} />
          <UrlSelectFilter param="status" label="Status" options={VEHICLE_STATUSES.map((s) => ({ value: s, label: vehicleStatus[s].label }))} />
        </TableToolbar>
        <VehiclesTable
          rows={rows}
          filtered={Boolean(params.q || fuel || status)}
          canCreate={canCreate}
          canViewCustomers={can(ctx.access, "customers", "view")}
        />
        <Pagination total={total} page={params.page} size={params.size} />
      </Card>
    </>
  );
}
