import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { getVehicleOption } from "@bms-carvolf/core/features/check-in/queries";
import { lineCatalogue } from "@bms-carvolf/core/features/estimates/queries";
import { staffOptions } from "@bms-carvolf/core/features/inspections/queries";
import { CreateServiceOrderForm } from "@/features/job-sheets/create-service-order-form";
import { can, hasFeature } from "@bms-carvolf/authorization/access";
import { requireModule } from "@bms-carvolf/core/server/auth/session";

export const metadata: Metadata = { title: "Create Job Card" };

/** One page: vehicle and owner, visit, services, parts and charges. ?vehicle=<id> preselects the vehicle. */
export default async function NewServiceOrderPage({ searchParams }: PageProps<"/job-sheets/new">) {
  const ctx = await requireModule("job_sheets", "create");
  const sp = await searchParams;
  const vehicleId = typeof sp.vehicle === "string" ? sp.vehicle : undefined;
  const [staff, options, prefill] = await Promise.all([
    staffOptions(ctx.garage.id),
    lineCatalogue(ctx.garage.id, ctx.branch.id),
    getVehicleOption(ctx.garage.id, vehicleId),
  ]);

  return (
    <>
      <PageHeader back="/job-sheets" title="Create Job Card" description={`Opens a Job ID and its Job Card at ${ctx.branch.name}.`} />
      <CreateServiceOrderForm
        staff={staff}
        prefill={prefill}
        defaultAdvisorId={ctx.staff.id}
        options={options}
        services={hasFeature(ctx.access, "job_services")}
        can={{
          createCustomer: can(ctx.access, "customers", "create"),
          createVehicle: can(ctx.access, "vehicles", "create"),
          changeOwner: can(ctx.access, "vehicles", "edit"),
        }}
      />
    </>
  );
}
