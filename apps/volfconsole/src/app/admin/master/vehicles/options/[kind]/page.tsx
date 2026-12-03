import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageTabs } from "@/components/layout/page-tabs";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@bms-carvolf/ui/card";
import { VEHICLE_OPTION_KINDS, type VehicleOptionKind } from "@/features/platform/masters/schemas";
import { listVehicleOptions } from "@/features/platform/masters/vehicle-option-queries";
import { AddVehicleOptionButton, VehicleOptionsTable } from "@/features/platform/masters/vehicle-option-ui";
import { vehicleMasterStats } from "@/features/platform/masters/vehicle-queries";
import { requirePlatform } from "@/server/auth/session";
import { VEHICLE_TABS, vehicleSummary } from "../../tabs";

export const metadata: Metadata = { title: "Vehicle Master" };

/** Fuel types, transmissions and segments garages pick from. Only a Super Admin changes them. */
export default async function VehicleOptionsPage({ params }: PageProps<"/admin/master/vehicles/options/[kind]">) {
  const ctx = await requirePlatform("vehicle_master");
  const { kind } = await params;
  if (!(VEHICLE_OPTION_KINDS as readonly string[]).includes(kind)) notFound();
  const k = kind as VehicleOptionKind;
  const superAdmin = ctx.platform.role === "super_admin";
  const [lists, stats] = await Promise.all([listVehicleOptions(), vehicleMasterStats()]);
  return (
    <>
      <PageHeader title="Vehicle Master" description={vehicleSummary(stats)} />
      <PageTabs actions={superAdmin ? <AddVehicleOptionButton kind={k} /> : undefined} tabs={VEHICLE_TABS} label="Vehicle master" />
      <Card className="gap-0 py-0">
        <VehicleOptionsTable kind={k} rows={lists[k]} canEdit={superAdmin} />
      </Card>
    </>
  );
}
