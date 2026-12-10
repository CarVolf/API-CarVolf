import type { Metadata } from "next";
import { PageTabs } from "@/components/layout/page-tabs";
import { Car, CarFront, Users, Wrench } from "lucide-react";
import { redirect } from "next/navigation";
import { ExportCsvButton } from "@/components/data-table/export-button";
import { Pagination } from "@/components/data-table/pagination";
import { TableToolbar } from "@/components/data-table/table-toolbar";
import { TabsRow } from "@/components/layout/tabs-row";
import { UrlSelectFilter } from "@/components/data-table/url-select-filter";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/layout/stat-card";
import { Card } from "@bms-carvolf/ui/card";
import { OwnersTable } from "@/features/customers/owners-table";
import { CUSTOMER_SORT, customerStats, listCustomers } from "@bms-carvolf/core/features/customers/queries";
import { CUSTOMER_TYPE_LABELS, CUSTOMER_TYPES } from "@bms-carvolf/core/features/customers/schemas";
import { AddVehicleButton } from "@/features/vehicles/vehicle-actions-bar";
import { VehiclesTable } from "@/features/vehicles/vehicles-table";
import { listVehicles, VEHICLE_SORT, vehicleStats } from "@bms-carvolf/core/features/vehicles/queries";
import { VEHICLE_STATUSES } from "@bms-carvolf/core/features/vehicles/schemas";
import { getVehicleMaster } from "@bms-carvolf/core/features/master/vehicle-master";
import { optionChoices } from "@bms-carvolf/core/features/vehicles/options";
import { can } from "@bms-carvolf/authorization/access";
import { parseListParams } from "@bms-carvolf/core/lib/list-params";
import { requireGarage, type GarageContext } from "@bms-carvolf/core/server/auth/session";
import { vehicleStatus } from "@bms-carvolf/core/config/status";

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
  // Customers are always added with their vehicle; the old ?new=1 link opens that form.
  if (sp.new === "1" && canAddVehicle) redirect("/vehicles/new");
  const [{ rows, total }, stats] = await Promise.all([listCustomers(params, { type, withVehicles: true }, ctx), customerStats()]);

  return (
    <>
      <PageHeader title="Vehicles & Customers" description="Customers and the vehicles they own." />
      {/* Customers as the primary tab under the top bar, with download and Add; filter and search sit above the table. */}
      <PageTabs
        actions={
          <>
            <ExportCsvButton href="/customers/export" params={sp} access={ctx.access} module="customers" iconOnly />
            {canAddVehicle && <AddVehicleButton />}
          </>
        } tabs={[{ href: "/vehicles", label: "Customers" }]} label="Vehicles and customers" />
      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Total Customers" value={stats.total} icon={Users} />
        <StatCard label="In Workshop" value={stats.inWorkshop} hint="Customers with an open job" icon={Wrench} />
        <StatCard label="Vehicles" value={stats.vehicles} icon={CarFront} />
        <StatCard label="Multi-Vehicle" value={stats.multiVehicle} hint="Customers with two or more" icon={Car} />
      </div>
      <TabsRow
        filters={
          <TableToolbar inline placeholder="Search name, mobile or registration">
            <UrlSelectFilter param="type" label="Type" options={CUSTOMER_TYPES.map((t) => ({ value: t, label: CUSTOMER_TYPE_LABELS[t] }))} />
          </TableToolbar>
        }
      />
      <Card className="gap-0 py-0">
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
  const [{ rows, total }, stats, master] = await Promise.all([listVehicles(params, { fuel, status }), vehicleStats(), getVehicleMaster()]);
  const canCreate = can(ctx.access, "vehicles", "create");

  return (
    <>
      <PageHeader title="Vehicles" description="Every vehicle with its owner and status." />
      <PageTabs
        actions={
          <>
            <ExportCsvButton href="/vehicles/export" params={sp} access={ctx.access} module="vehicles" iconOnly />
            {canCreate && <AddVehicleButton />}
          </>
        } tabs={[{ href: "/vehicles", label: "Vehicles" }]} label="Vehicles" />
      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Total Vehicles" value={stats.total} />
        <StatCard label="In Workshop" value={stats.inWorkshop} />
        <StatCard label="Insurance Due" value={stats.insuranceDue} hint="Expired or due within 30 days" />
        <StatCard label="PUC Due" value={stats.pucDue} hint="Expired or due within 30 days" />
      </div>
      <TabsRow
        filters={
          <TableToolbar inline placeholder="Registration, make, model, owner or mobile">
            <UrlSelectFilter param="fuel" label="Fuel" options={optionChoices(master.fuels, fuel)} />
            <UrlSelectFilter param="status" label="Status" options={VEHICLE_STATUSES.map((s) => ({ value: s, label: vehicleStatus[s].label }))} />
          </TableToolbar>
        }
      />
      <Card className="gap-0 py-0">
        <VehiclesTable rows={rows} filtered={Boolean(params.q || fuel || status)} canCreate={canCreate} canViewCustomers={false} />
        <Pagination total={total} page={params.page} size={params.size} />
      </Card>
    </>
  );
}
