import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { PageTabs } from "@/components/layout/page-tabs";
import { staffTabs } from "@/features/staff/staff-tabs";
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
      <PageHeader title="Staff" description="What each role can open and change." />
      <PageTabs tabs={staffTabs(true)} label="Staff sections" actions={<NewRoleButton roles={roles.map((r) => ({ id: r.id, name: r.name }))} />} />
      <Card className="gap-0 py-0">
        <RolesTable rows={roles} />
      </Card>
    </>
  );
}
