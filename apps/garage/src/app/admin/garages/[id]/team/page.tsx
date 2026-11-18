import type { Metadata } from "next";
import { Users } from "lucide-react";
import { EmptyState } from "@/components/layout/empty-state";
import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getGarageTeam } from "@/features/platform/garages/queries";
import { OwnerInviteButton } from "@/features/platform/garages/owner-invite-button";
import { loginState, recordStatus } from "@/config/status";
import { formatMobile } from "@/lib/validation";

export const metadata: Metadata = { title: "Garage Team" };

export default async function GarageTeamPage({ params }: PageProps<"/admin/garages/[id]/team">) {
  const { id } = await params;
  const rows = await getGarageTeam(id);
  const ownerPending = rows.some((r) => r.roleKey === "garage_admin" && r.status === "active" && r.login !== "active");
  return (
    <Card className="gap-0 py-0">
      <CardHeader className="py-4">
        <CardTitle>Team</CardTitle>
        <CardDescription>The garage manages its own staff. CarVolf can issue a new login link for the owner.</CardDescription>
        {ownerPending && (
          <CardAction>
            <OwnerInviteButton garageId={id} />
          </CardAction>
        )}
      </CardHeader>
      {rows.length === 0 ? (
        <EmptyState icon={Users} title="No staff" description="This garage has no staff records." />
      ) : (
        <Table label="Team">
          <TableHeader>
            <TableRow className="hairline-t">
              <TableHead>Name</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Contact</TableHead>
              <TableHead>Login</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((s) => (
              <TableRow key={s.id}>
                <TableCell>
                  <div className="txt-compact-small-plus">{s.name}</div>
                  <div className="font-mono txt-compact-xsmall text-ui-fg-muted">{s.code}</div>
                </TableCell>
                <TableCell>{s.roleName ?? "—"}</TableCell>
                <TableCell>
                  <div className="txt-compact-small">{s.email ?? "—"}</div>
                  {s.phone && <div className="txt-compact-xsmall text-ui-fg-muted txt-numeric">{formatMobile(s.phone)}</div>}
                </TableCell>
                <TableCell>
                  <Badge color={loginState[s.login].color}>{loginState[s.login].label}</Badge>
                </TableCell>
                <TableCell>
                  <Badge color={recordStatus[s.status].color}>{recordStatus[s.status].label}</Badge>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Card>
  );
}
