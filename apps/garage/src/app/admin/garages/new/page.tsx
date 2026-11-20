import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { getLocationOptions } from "@/features/master/locations";
import { GarageWizard } from "@/features/platform/garages/garage-wizard";
import { plansForConsole, wizardServiceOptions } from "@/features/platform/garages/queries";
import { requirePlatform } from "@/server/auth/session";

export const metadata: Metadata = { title: "Add Garage" };

export default async function NewGaragePage() {
  await requirePlatform("garages");
  const [plans, services, locations] = await Promise.all([plansForConsole(), wizardServiceOptions(), getLocationOptions()]);
  return (
    <>
      <PageHeader back="/admin/garages" title="Add Garage" description="Creates the garage, its main branch, roles, owner login and plan in one step." />
      <GarageWizard plans={plans} services={services} locations={locations} />
    </>
  );
}
