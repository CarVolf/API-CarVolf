import type { Metadata } from "next";
import { Users } from "lucide-react";
import { EmptyState } from "@/components/layout/empty-state";
import { StatusBadge } from "@/components/carvolf/status-badge";
import { Card, CardAction, CardDescription, CardHeader, CardTitle } from "@bms-carvolf/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@bms-carvolf/ui/table";
import { getGarageRoles, getGarageTeam } from "@bms-carvolf/core/features/platform/garages/queries";
import { EditMemberButton } from "@/features/platform/garages/garage-editors";
import { OwnerInviteButton } from "@/features/platform/garages/owner-invite-button";
import { TemporaryPasswordButton } from "@/features/platform/garages/temporary-password-button";
import { requirePlatform } from "@bms-carvolf/core/server/auth/session";
import { loginState, recordStatus } from "@bms-carvolf/core/config/status";
import { formatMobile } from "@bms-carvolf/core/lib/validation";

export const metadata: Metadata = { title: "Garage Team" };

export default async function GarageTeamPage({ params }: PageProps<"/admin/garages/[id]/team">) {
  const { id } = await params;
  const [ctx, rows, roles] = await Promise.all([requirePlatform("garages"), getGarageTeam(id), getGarageRoles(id)]);
  const ownerPending = rows.some((r) => r.roleKey === "garage_admin" && r.status === "active" && r.login !== "active");
  // A temporary password needs a login to put it on; New Owner Link creates one.
  const owner = rows.find((r) => r.roleKey === "garage_admin" && r.status === "active" && r.login !== "none");
  const superAdmin = ctx.platform.role === "super_admin";
  return (
    <Card className="gap-0 py-0">
      <CardHeader className="py-4">
        <CardTitle>Team</CardTitle>
        <CardDescription>The garage manages its own staff. CarVolf can edit anyone here and issue the owner a new login link or a temporary password. Open Garage for everything else.</CardDescription>
        {(ownerPending || (superAdmin && owner)) && (
          <CardAction className="flex flex-wrap justify-end gap-2">
            {superAdmin && owner && <TemporaryPasswordButton garageId={id} ownerName={owner.name} />}
            {ownerPending && <OwnerInviteButton garageId={id} />}
          </CardAction>
        )}
      </CardHeader>
      {rows.length === 0 ? (
        <EmptyState icon={Users} title="No staff" description="This garage has no staff records." />
      ) : (
        <Table label="Team">
          <TableHeader>
            <TableRow className="border-t">
              <TableHead>Name</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Contact</TableHead>
              <TableHead>Login</TableHead>
              <TableHead>Status</TableHead>
              {superAdmin && (
                <TableHead>
                  <span className="sr-only">Actions</span>
                </TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((s) => (
              <TableRow key={s.id}>
                <TableCell>
                  <div className="text-sm font-medium">{s.name}</div>
                  <div className="font-mono text-xs text-muted-foreground">{s.code}</div>
                </TableCell>
                <TableCell>{s.roleName ?? "—"}</TableCell>
                <TableCell>
                  <div className="text-sm">{s.email ?? "—"}</div>
                  {s.phone && <div className="text-xs text-muted-foreground tabular-nums">{formatMobile(s.phone)}</div>}
                </TableCell>
                <TableCell>
                  <StatusBadge tone={loginState[s.login].color}>{loginState[s.login].label}</StatusBadge>
                </TableCell>
                <TableCell>
                  <StatusBadge tone={recordStatus[s.status].color}>{recordStatus[s.status].label}</StatusBadge>
                </TableCell>
                {superAdmin && (
                  <TableCell className="text-right">
                    {/* A member with no role (old data) gets one here. */}
                    <EditMemberButton
                      garageId={id}
                      staffId={s.id}
                      hasLogin={s.login !== "none"}
                      roles={roles}
                      defaults={{ name: s.name, phone: s.phone ? formatMobile(s.phone) : "", email: s.email ?? "", roleId: s.roleId ?? "", status: s.status === "disabled" ? "disabled" : "active" }}
                    />
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Card>
  );
}
