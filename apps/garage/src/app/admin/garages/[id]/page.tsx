import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { History } from "lucide-react";
import { DetailList } from "@/components/layout/detail-list";
import { EmptyState } from "@/components/layout/empty-state";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getGarageOverview } from "@/features/platform/garages/queries";
import { GARAGE_TYPE_LABELS } from "@/features/platform/garages/schemas";
import { formatDate, formatDateTime } from "@/lib/format";
import { formatMobile } from "@/lib/validation";
import { markerColor, recordStatus } from "@/config/status";

export const metadata: Metadata = { title: "Garage" };

export default async function GarageOverviewPage({ params }: PageProps<"/admin/garages/[id]">) {
  const { id } = await params;
  const data = await getGarageOverview(id);
  if (!data) notFound();
  const { garage: g, branches, owner, history } = data;

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[1fr_320px]">
      <div className="flex flex-col gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Profile</CardTitle>
          </CardHeader>
          <CardContent>
            <DetailList
              items={[
                ["Garage Code", <span key="c" className="font-mono">{g.code}</span>],
                ["Type", GARAGE_TYPE_LABELS[g.type]],
                ["GSTIN", g.gstin ? <span key="g" className="font-mono">{g.gstin}</span> : null],
                ["Phone", formatMobile(g.phone)],
                ["Email", g.email],
                ["Joined", formatDate(g.createdAt)],
                ["Approval", g.approvedAt ? `Approved ${formatDate(g.approvedAt)}` : g.requiresApproval ? "Waiting for approval" : null],
              ]}
            />
          </CardContent>
        </Card>
        <Card className="gap-0 pb-0">
          <CardHeader className="pb-3">
            <CardTitle>Branches</CardTitle>
          </CardHeader>
          <ul>
            {branches.map((b) => (
              <li key={b.id} className="flex flex-wrap items-start justify-between gap-2 hairline-t border-ui-border-base px-4 py-3">
                <div className="min-w-0">
                  <p className="txt-compact-small-plus text-ui-fg-base">
                    {b.name} <span className="font-mono txt-compact-xsmall text-ui-fg-muted">{b.code}</span>
                  </p>
                  <p className="txt-compact-small text-ui-fg-subtle">{[b.addressLine1, b.addressLine2, b.city, b.state, b.pincode].filter(Boolean).join(", ") || "No address"}</p>
                  {b.gstin && <p className="font-mono txt-compact-xsmall text-ui-fg-muted">{b.gstin}</p>}
                </div>
                <div className="flex gap-1">
                  {b.isPrimary && <Badge color={markerColor}>Primary</Badge>}
                  {b.status !== "active" && <Badge color={recordStatus[b.status].color}>{recordStatus[b.status].label}</Badge>}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </div>
      <div className="flex flex-col gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Owner</CardTitle>
          </CardHeader>
          <CardContent>
            {owner ? (
              <DetailList columns={1} items={[["Name", owner.name], ["Email", owner.email], ["Mobile", formatMobile(owner.phone)]]} />
            ) : (
              <p className="txt-compact-small text-ui-fg-muted">No active Garage Admin.</p>
            )}
          </CardContent>
        </Card>
        <Card className="gap-0 pb-0">
          <CardHeader className="pb-3">
            <CardTitle>Status History</CardTitle>
          </CardHeader>
          {history.length === 0 ? (
            <EmptyState icon={History} title="No changes yet" description="Approvals, status and plan changes appear here." />
          ) : (
            <ol>
              {history.map((h) => (
                <li key={h.id} className="hairline-t border-ui-border-base px-4 py-3">
                  <p className="txt-compact-small text-ui-fg-base">{h.summary ?? h.action}</p>
                  <p className="txt-compact-xsmall text-ui-fg-muted">
                    {formatDateTime(h.at)}
                    {h.actor ? ` · ${h.actor}` : ""}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>
    </div>
  );
}
