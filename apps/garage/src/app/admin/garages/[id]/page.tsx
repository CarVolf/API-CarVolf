import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { History } from "lucide-react";
import { DetailList } from "@/components/layout/detail-list";
import { EmptyState } from "@/components/layout/empty-state";
import { StatusBadge } from "@/components/carvolf/status-badge";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@bms-carvolf/ui/card";
import { getLocationOptions } from "@bms-carvolf/core/features/master/locations";
import { EditGarageDetailsButton } from "@/features/platform/garages/garage-details-sheet";
import { EditBranchButton } from "@/features/platform/garages/garage-editors";
import { BrandColorForm } from "@/features/platform/garages/brand-color-form";
import { getGarageOverview } from "@bms-carvolf/core/features/platform/garages/queries";
import { GARAGE_TYPE_LABELS } from "@bms-carvolf/core/features/platform/garages/schemas";
import { formatDate, formatDateTime } from "@bms-carvolf/utils/format";
import { formatMobile } from "@bms-carvolf/core/lib/validation";
import { requirePlatform } from "@bms-carvolf/core/server/auth/session";
import { markerColor, recordStatus } from "@bms-carvolf/core/config/status";

export const metadata: Metadata = { title: "Garage" };

export default async function GarageOverviewPage({ params }: PageProps<"/admin/garages/[id]">) {
  const { id } = await params;
  const [ctx, data, locations] = await Promise.all([requirePlatform("garages"), getGarageOverview(id), getLocationOptions()]);
  if (!data) notFound();
  const { garage: g, branches, owner, history, brandColor } = data;
  const main = branches.find((b) => b.isPrimary);

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[1fr_320px]">
      <div className="flex flex-col gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Profile</CardTitle>
            {/* Locked details (legal name, GSTIN, PAN): Super Admin only (rbac-permission-matrix §3). */}
            {ctx.platform.role === "super_admin" && (
            <CardAction>
              <EditGarageDetailsButton
                garageId={g.id}
                garageCode={g.code}
                locations={locations}
                defaults={{
                  name: g.name,
                  legalName: g.legalName ?? "",
                  type: g.type,
                  gstin: g.gstin ?? "",
                  pan: g.pan ?? "",
                  phone: g.phone ? formatMobile(g.phone) : "",
                  email: g.email ?? "",
                  website: g.website ?? "",
                  addressLine1: main?.addressLine1 ?? "",
                  addressLine2: main?.addressLine2 ?? "",
                  stateId: main?.stateId ?? "",
                  cityId: main?.cityId ?? "",
                  pincode: main?.pincode ?? "",
                }}
              />
            </CardAction>
            )}
          </CardHeader>
          <CardContent>
            <DetailList
              items={[
                ["Garage Code", <span key="c" className="font-mono">{g.code}</span>],
                ["Legal Name", g.legalName],
                ["Type", GARAGE_TYPE_LABELS[g.type]],
                ["GSTIN", g.gstin ? <span key="g" className="font-mono">{g.gstin}</span> : null],
                ["PAN", g.pan ? <span key="p" className="font-mono">{g.pan}</span> : null],
                ["Phone", formatMobile(g.phone)],
                ["Email", g.email],
                ["Website", g.website],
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
              <li key={b.id} className="flex flex-wrap items-start justify-between gap-2 border-t border-border px-4 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground">
                    {b.name} <span className="font-mono text-xs text-muted-foreground">{b.code}</span>
                  </p>
                  <p className="text-sm text-muted-foreground">{[b.addressLine1, b.addressLine2, b.city, b.state, b.pincode].filter(Boolean).join(", ") || "No address"}</p>
                  {b.gstin && <p className="font-mono text-xs text-muted-foreground">{b.gstin}</p>}
                </div>
                <div className="flex items-center gap-1">
                  {b.isPrimary && <StatusBadge tone={markerColor}>Primary</StatusBadge>}
                  {b.status !== "active" && <StatusBadge tone={recordStatus[b.status].color}>{recordStatus[b.status].label}</StatusBadge>}
                  <EditBranchButton
                    garageId={g.id}
                    branchId={b.id}
                    locations={locations}
                    defaults={{
                      name: b.name,
                      phone: b.phone ? formatMobile(b.phone) : "",
                      email: b.email ?? "",
                      gstin: b.gstin ?? "",
                      addressLine1: b.addressLine1 ?? "",
                      addressLine2: b.addressLine2 ?? "",
                      stateId: b.stateId ?? "",
                      cityId: b.cityId ?? "",
                      pincode: b.pincode ?? "",
                    }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </div>
      <div className="flex flex-col gap-4">
        {/* Brand colour for paid garages: Super Admin only, never the garage itself (rbac-permission-matrix §3). */}
        {ctx.platform.role === "super_admin" && <BrandColorForm garageId={g.id} saved={brandColor.saved} allowed={brandColor.active} />}
        <Card>
          <CardHeader>
            <CardTitle>Owner</CardTitle>
          </CardHeader>
          <CardContent>
            {owner ? (
              <DetailList columns={1} items={[["Name", owner.name], ["Email", owner.email], ["Mobile", formatMobile(owner.phone)]]} />
            ) : (
              <p className="text-sm text-muted-foreground">No active Garage Admin.</p>
            )}
          </CardContent>
        </Card>
        <Card className="gap-0 pb-0">
          <CardHeader className="pb-3">
            <CardTitle>Status History</CardTitle>
          </CardHeader>
          {history.length === 0 ? (
            <EmptyState icon={History} title="No changes yet" description="Approvals, edits, status and plan changes appear here." />
          ) : (
            <ol>
              {history.map((h) => (
                <li key={h.id} className="border-t border-border px-4 py-3">
                  <p className="text-sm text-foreground">{h.summary ?? h.action}</p>
                  <p className="text-xs text-muted-foreground">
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
