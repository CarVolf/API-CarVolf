import type { Metadata } from "next";
import { TabsRow } from "@/components/layout/tabs-row";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Users } from "lucide-react";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getRole } from "@/features/staff/queries";
import { RoleMatrix } from "@/features/staff/role-matrix";
import { ADMIN_ROLE_KEY } from "@/features/staff/rules";
import { LOGIN_STATE_LABELS } from "@/features/staff/schemas";
import { requireModule } from "@/server/auth/session";
import { recordStatus } from "@/config/status";

export const metadata: Metadata = { title: "Role" };

export default async function RolePage({ params }: PageProps<"/staff/roles/[id]">) {
  const ctx = await requireModule("staff", "settings");
  const { id } = await params;
  const data = await getRole(id);
  if (!data) notFound();
  const { role, assigned } = data;

  return (
    <>
      <PageHeader
        title={role.name}
        description={[role.isSystem ? "System role" : "Custom role", `${assigned.length} assigned`, role.description].filter(Boolean).join(" · ")}
      />
      <Tabs defaultValue="permissions">
        <TabsRow
          className="mb-0"
          actions={
            <Button variant="transparent" nativeButton={false} render={<Link href="/staff/roles" />}>
              <ArrowLeft />
              Roles & Permissions
            </Button>
        }
        >
          <TabsList>
            <TabsTrigger value="permissions">Permissions</TabsTrigger>
            <TabsTrigger value="staff">Assigned Staff ({assigned.length})</TabsTrigger>
          </TabsList>
        </TabsRow>
        <TabsContent value="permissions" className="mt-4">
          <RoleMatrix
            key={role.updatedAt.toISOString()}
            role={{ id: role.id, key: role.key, name: role.name, description: role.description, isSystem: role.isSystem, permissions: role.permissions }}
            enabledModules={ctx.access.modules}
            assignedCount={assigned.length}
            isAdminRole={role.key === ADMIN_ROLE_KEY}
          />
        </TabsContent>
        <TabsContent value="staff" className="mt-4">
          <Card className="gap-0 py-0">
            {assigned.length === 0 ? (
              <EmptyState icon={Users} title="No staff have this role" description="Assign it from a staff member's Edit sheet." />
            ) : (
              <Table label="Staff with this role">
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Designation</TableHead>
                    <TableHead>Login</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {assigned.map((s) => (
                    <TableRow key={s.id}>
                      <TableCell>
                        <Link href={`/staff/${s.id}`} className="txt-compact-small-plus hover:underline">{s.name}</Link>
                        <div className="font-mono txt-compact-xsmall text-ui-fg-muted">{s.employeeCode}</div>
                      </TableCell>
                      <TableCell className="text-ui-fg-subtle">{s.designation ?? "—"}</TableCell>
                      <TableCell className="whitespace-nowrap">{LOGIN_STATE_LABELS[s.login]}</TableCell>
                      <TableCell>
                        <Badge color={recordStatus[s.status].color}>{recordStatus[s.status].label}</Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Card>
        </TabsContent>
      </Tabs>
    </>
  );
}
