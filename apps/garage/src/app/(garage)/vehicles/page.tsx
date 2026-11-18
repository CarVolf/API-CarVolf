import type { Metadata } from "next";
import { Car, CarFront, Users, Wrench } from "lucide-react";
import { redirect } from "next/navigation";
import { ExportCsvButton } from "@/components/data-table/export-button";
import { Pagination } from "@/components/data-table/pagination";
import { TableToolbar } from "@/components/data-table/table-toolbar";
import { UrlSelectFilter } from "@/components/data-table/url-select-filter";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/layout/stat-card";
import { Card } from "@/components/ui/card";
import { AddCustomerButton } from "@/features/customers/customer-actions-bar";
import { OwnersTable } from "@/features/customers/owners-table";
import { getLocationOptions } from "@/features/master/locations";
import { CUSTOMER_SORT, customerStats, listCustomers } from "@/features/customers/queries";
import { CUSTOMER_TYPE_LABELS, CUSTOMER_TYPES } from "@/features/customers/schemas";
import { AddVehicleButton } from "@/features/vehicles/vehicle-actions-bar";
import { VehiclesTable } from "@/features/vehicles/vehicles-table";
import { listVehicles, VEHICLE_SORT, vehicleStats } from "@/features/vehicles/queries";
import { FUEL_LABELS, FUELS, VEHICLE_STATUSES } from "@/features/vehicles/schemas";
import { can } from "@/lib/access";
import { parseListParams } from "@/lib/list-params";
import { requireGarage, type GarageContext } from "@/server/auth/session";
import { vehicleStatus } from "@/config/status";

export const metadata: Metadata = { title: "Vehicles & Customers" };

type SP = Awaited<PageProps<"/vehicles">["searchParams"]>;

/**
 * Vehicles & Customers, one page: each customer with the vehicles they own (a customer can own
 * several; each vehicle has one current owner). /customers redirects here. People who can see
 * vehicles but not customers (technicians, QC) keep the vehicle list, which shows no more about
 * owners than before.
 */
export default async function VehiclesPage({ searchParams }: PageProps<"/vehicles">) {
  const ctx = await requireGarage();
  const sp = await searchParams;
  if (can(ctx.access, "customers", "view")) return <OwnersAndVehicles ctx={ctx} sp={sp} />;
  if (can(ctx.access, "vehicles", "view")) return <VehicleList ctx={ctx} sp={sp} />;
  redirect("/no-access?module=vehicles");
}

async function OwnersAndVehicles({ ctx, sp }: { ctx: GarageContext; sp: SP }) {
  const params = parseListParams(sp, CUSTOMER_SORT);
  const type = typeof sp.type === "string" ? sp.type : undefined;
  const canAddVehicle = can(ctx.access, "vehicles", "create");
  const canAddCustomer = can(ctx.access, "customers", "create");
  const [{ rows, total }, stats, locations] = await Promise.all([
    listCustomers(params, { type, withVehicles: true }, ctx),
    customerStats(),
    canAddCustomer ? getLocationOptions() : null,
  ]);

  return (
    <>
      <PageHeader
        title="Vehicles & Customers"
        description="Every customer with the vehicles they own. Open a row to see their vehicles."
        actions={
          <>
            <ExportCsvButton href="/customers/export" params={sp} access={ctx.access} module="customers" iconOnly />
            {/* Secondary: a customer with no vehicle yet, such as a counter-sale buyer. */}
            {locations && <AddCustomerButton locations={locations} variant="secondary" defaultOpen={sp.new === "1"} />}
            {canAddVehicle && <AddVehicleButton />}
          </>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Total Customers" value={stats.total} icon={Users} />
        <StatCard label="In Workshop" value={stats.inWorkshop} hint="Customers with an open job" icon={Wrench} />
        <StatCard label="Vehicles" value={stats.vehicles} icon={CarFront} />
        <StatCard label="Multi-Vehicle" value={stats.multiVehicle} hint="Customers with two or more" icon={Car} />
      </div>
      <Card className="gap-0 py-0">
        <TableToolbar title="Customers" placeholder="Search name, mobile or registration">
          <UrlSelectFilter param="type" label="Type" options={CUSTOMER_TYPES.map((t) => ({ value: t, label: CUSTOMER_TYPE_LABELS[t] }))} />
        </TableToolbar>
        <OwnersTable
          rows={rows}
          filtered={Boolean(params.q || type)}
          canViewVehicles={can(ctx.access, "vehicles", "view")}
          canAddVehicle={canAddVehicle}
        />
        <Pagination total={total} page={params.page} size={params.size} />
      </Card>
    </>
  );
}

async function VehicleList({ ctx, sp }: { ctx: GarageContext; sp: SP }) {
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
        <VehiclesTable rows={rows} filtered={Boolean(params.q || fuel || status)} canCreate={canCreate} canViewCustomers={false} />
        <Pagination total={total} page={params.page} size={params.size} />
      </Card>
    </>
  );
}
