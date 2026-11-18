import type { Metadata } from "next";
import { formatMobile } from "@/lib/validation";
import Link from "next/link";
import { ImageIcon } from "lucide-react";
import { DetailList } from "@/components/layout/detail-list";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { GarageProfileForm } from "@/features/garage-profile/profile-form";
import { getGarageProfile } from "@/features/garage-profile/queries";
import { daysLeft } from "@/features/garage-profile/schemas";
import { garageStatus } from "@/config/status";
import { can } from "@/lib/access";
import { formatDate, formatNumber } from "@/lib/format";
import { requireModule } from "@/server/auth/session";
import { SectionTabs } from "@/components/layout/section-tabs";

export const metadata: Metadata = { title: "Garage Profile" };

export default async function GarageProfilePage() {
  const ctx = await requireModule("garage_profile");
  const data = await getGarageProfile();
  const g = data.garage;
  const p = data.profile;
  const sub = data.subscription;
  const status = garageStatus[g.status];
  const nameReq = data.pending.name;
  const validTill = sub ? (sub.status === "trialing" && sub.trialEndsAt ? sub.trialEndsAt : sub.currentPeriodEnd) : null;
  const pb = data.primaryBranch;

  return (
    <>
      <PageHeader title="Garage Profile" description="How this garage appears to customers on CarVolf." />
      <SectionTabs entry="settings" access={ctx.access} label="Settings" />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Logo and Photos</CardTitle>
            </CardHeader>
            <EmptyState icon={ImageIcon} title="Uploads arrive with file storage" description="Logo, cover image and up to 10 workshop photos can be added once file storage is switched on." />
          </Card>
          <GarageProfileForm
            canEdit={can(ctx.access, "garage_profile", "edit")}
            pendingName={nameReq ? { requested: String(nameReq.requestedValue ?? ""), since: nameReq.createdAt } : null}
            defaults={{
              name: g.name,
              tagline: g.tagline ?? "",
              description: g.description ?? "",
              phone: g.phone ? formatMobile(g.phone) : "",
              email: g.email ?? "",
              website: g.website ?? "",
              establishedYear: g.establishedYear ? String(g.establishedYear) : "",
              services: p.services,
              hours: p.hours,
              social: {
                facebook: p.social.facebook ?? "",
                instagram: p.social.instagram ?? "",
                youtube: p.social.youtube ?? "",
                googleMaps: p.social.googleMaps ?? "",
              },
              preferences: p.preferences,
            }}
          />
        </div>

        <aside className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Account</CardTitle>
            </CardHeader>
            <CardContent>
              <DetailList
                columns={1}
                items={[
                  ["Status", <Badge key="s" color={status.color}>{status.label}</Badge>],
                  ["Garage Code", <span key="c" className="font-mono">{g.code}</span>],
                  ["Plan", sub ? `${sub.planName} · ${sub.cycle === "yearly" ? "Yearly" : "Monthly"}${sub.status === "trialing" ? " (Trial)" : ""}` : "No active plan"],
                  ["Valid Till", validTill ? `${formatDate(validTill)} · ${daysLeft(validTill)} days left` : null],
                ]}
              />
              <p className="mt-3 txt-compact-xsmall text-ui-fg-muted">The garage code prefixes every Job ID and is set by CarVolf.</p>
              {can(ctx.access, "subscription") && (
                <Link href="/subscription" className="mt-3 inline-block txt-compact-small text-ui-fg-interactive hover:underline">
                  View Subscription
                </Link>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>At a Glance</CardTitle>
            </CardHeader>
            <CardContent>
              <DetailList
                columns={1}
                items={[
                  ["Branches", <span key="b" className="txt-numeric">{formatNumber(data.counts.branches)}</span>],
                  ["Active Staff", <span key="s" className="txt-numeric">{formatNumber(data.counts.activeStaff)}</span>],
                  ["Customers", <span key="c" className="txt-numeric">{formatNumber(data.counts.customers)}</span>],
                ]}
              />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Registered Details</CardTitle>
            </CardHeader>
            <CardContent>
              <DetailList
                columns={1}
                items={[
                  ["GSTIN", g.gstin ? <span key="g" className="font-mono">{g.gstin}</span> : null],
                  [
                    "Registered Address",
                    pb ? <span key="a" className="whitespace-normal">{[pb.addressLine1, pb.addressLine2, pb.cityName, [pb.stateName, pb.pincode].filter(Boolean).join(" ")].filter(Boolean).join(", ")}</span> : null,
                  ],
                ]}
              />
              <p className="mt-3 txt-compact-xsmall text-ui-fg-muted">
                Change GSTIN in Settings and the address on the primary branch. Both need CarVolf approval.
              </p>
              {pb && can(ctx.access, "branches") && (
                <Link href={`/branches/${pb.id}`} className="mt-2 inline-block txt-compact-small text-ui-fg-interactive hover:underline">
                  Open Primary Branch
                </Link>
              )}
            </CardContent>
          </Card>
        </aside>
      </div>
    </>
  );
}
