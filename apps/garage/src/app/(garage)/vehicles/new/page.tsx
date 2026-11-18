import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { getVehicleMaster } from "@/features/master/vehicle-master";
import { getOwnerOption } from "@/features/vehicles/queries";
import { NewVehicleForm } from "@/features/vehicles/vehicle-form";
import { can } from "@/lib/access";
import { requireModule } from "@/server/auth/session";

export const metadata: Metadata = { title: "Add Vehicle" };

export default async function NewVehiclePage({ searchParams }: PageProps<"/vehicles/new">) {
  const ctx = await requireModule("vehicles", "create");
  const sp = await searchParams;
  const customerId = typeof sp.customer === "string" ? sp.customer : undefined;
  const [master, owner] = await Promise.all([getVehicleMaster(), getOwnerOption(customerId)]);

  return (
    <>
      <PageHeader title="Add Vehicle" description="Registration must be unique in this garage. Pick the make and model from the list, or type one that isn't listed." />
      <NewVehicleForm master={master} initialOwner={owner} canCreateCustomer={can(ctx.access, "customers", "create")} />
    </>
  );
}
