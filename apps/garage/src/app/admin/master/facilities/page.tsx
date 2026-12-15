import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@bms-carvolf/ui/card";
import { MasterTabs } from "@/features/platform/masters/master-tabs";
import { listFacilities } from "@bms-carvolf/core/features/platform/masters/facility-queries";
import { AddFacilityButton, FacilitiesTable } from "@/features/platform/masters/facility-ui";
import { requirePlatform } from "@bms-carvolf/core/server/auth/session";
import { DeleteAllButton } from "@/features/platform/masters/delete-all-ui";
import { ImportButton } from "@/features/platform/masters/import-ui";

/** Imports run every row of a file in one server action (up to 2,000 rows). */
export const maxDuration = 300;

export const metadata: Metadata = { title: "Facility Master" };

/** Facilities garages tick on their branches. Only a Super Admin adds, renames or deletes them. */
export default async function FacilityMasterPage() {
  const ctx = await requirePlatform("service_master");
  const superAdmin = ctx.platform.role === "super_admin";
  const rows = await listFacilities();
  return (
    <>
      <PageHeader title="Facility Master" description={`${rows.length} ${rows.length === 1 ? "facility" : "facilities"} garages can list on their branches.`} />
      <MasterTabs actions={superAdmin ? (
          <>
            <DeleteAllButton kind="facilities" />
            <ImportButton kind="facilities" />
            <AddFacilityButton />
          </>
        ) : undefined} />
      <Card className="gap-0 py-0">
        <FacilitiesTable rows={rows} canEdit={superAdmin} />
      </Card>
    </>
  );
}
