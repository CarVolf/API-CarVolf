import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/ui/card";
import { listRoles } from "@/features/staff/queries";
import { NewRoleButton, RolesTable } from "@/features/staff/roles-table";
import { requireModule } from "@/server/auth/session";

export const metadata: Metadata = { title: "Roles & Permissions" };

export default async function RolesPage() {
  await requireModule("staff", "settings");
  const roles = await listRoles();

  return (
    <>
      <PageHeader back="/staff"
        title="Roles & Permissions"
        description="What each role can open and change. At least one Garage Admin must remain."
        actions={
          <>
            <NewRoleButton roles={roles.map((r) => ({ id: r.id, name: r.name }))} />
          </>
        }
      />
      <Card className="gap-0 py-0">
        <RolesTable rows={roles} />
      </Card>
    </>
  );
}
