import type { Metadata } from "next";
import { PageTabs } from "@/components/layout/page-tabs";
import { formatMobile } from "@/lib/validation";
import Link from "next/link";
import { DetailList } from "@/components/layout/detail-list";
import { PageHeader } from "@/components/layout/page-header";
import { StatusBadge } from "@/components/carvolf/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { GarageProfileForm } from "@/features/garage-profile/profile-form";
import { GarageImagesPanel } from "@/features/garage-profile/garage-images-panel";
import { getBrandAssets } from "@/features/platform/branding/queries";
import { getGarageProfile } from "@/features/garage-profile/queries";
import { daysLeft } from "@/features/garage-profile/schemas";
import { garageStatus } from "@/config/status";
import { CopyButton } from "@/features/garage-profile/copy-button";
import { GARAGE_TYPE_LABELS } from "@/features/platform/garages/schemas";
import { can } from "@/lib/access";
import { formatDate, formatNumber } from "@/lib/format";
import { requireModule } from "@/server/auth/session";

export const metadata: Metadata = { title: "Garage Profile" };

export default async function GarageProfilePage() {
  const ctx = await requireModule("garage_profile");
  const [data, brand] = await Promise.all([getGarageProfile(), getBrandAssets()]);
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
      <PageTabs section="settings" access={ctx.access} label="Settings" />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Icon and Cover</CardTitle>
            </CardHeader>
            <CardContent>
              <GarageImagesPanel
                icon={g.logoKey}
                cover={g.coverKey}
                defaults={{ icon: brand.garageIcon ?? "/brand/carvolf-logo.svg", cover: brand.garageCover ?? null }}
                canEdit={can(ctx.access, "garage_profile", "edit")}
              />
            </CardContent>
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
              businessType: g.type,
              owner: { name: p.owner.name ?? "", phone: p.owner.phone ? formatMobile(p.owner.phone) : "", email: p.owner.email ?? "", designation: p.owner.designation ?? "" },
              services: p.services,
              hours: p.hours,
              social: {
                facebook: p.social.facebook ?? "",
                instagram: p.social.instagram ?? "",
                youtube: p.social.youtube ?? "",
                googleMaps: p.social.googleMaps ?? "",
                x: p.social.x ?? "",
                linkedin: p.social.linkedin ?? "",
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
                  ["Status", <StatusBadge key="s" tone={status.color}>{status.label}</StatusBadge>],
                  ["Garage Code", <span key="c" className="font-mono">{g.code}</span>],
                  ["Plan", sub ? `${sub.planName} · ${sub.cycle === "yearly" ? "Yearly" : "Monthly"}${sub.status === "trialing" ? " (Trial)" : ""}` : "No active plan"],
                  ["Member Since", formatDate(g.createdAt)],
                  ["Valid Till", validTill ? `${formatDate(validTill)} · ${daysLeft(validTill)} days left` : null],
                ]}
              />
              <p className="mt-3 text-xs text-muted-foreground">The garage code prefixes every Job ID and is set by CarVolf.</p>
              {can(ctx.access, "subscription") && (
                <Link href="/subscription" className="mt-3 inline-block text-sm text-primary hover:underline">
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
                  ["Branches", <span key="b" className="tabular-nums">{formatNumber(data.counts.branches)}</span>],
                  ["Active Staff", <span key="s" className="tabular-nums">{formatNumber(data.counts.activeStaff)}</span>],
                  ["Customers", <span key="c" className="tabular-nums">{formatNumber(data.counts.customers)}</span>],
                  ["Vehicles", <span key="v" className="tabular-nums">{formatNumber(data.counts.vehicles)}</span>],
                  ["Job Cards", <span key="j" className="tabular-nums">{formatNumber(data.counts.jobCards)}</span>],
                ]}
              />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Payments</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {pb ? (
                <>
                  <DetailList
                    columns={1}
                    items={[
                      ["UPI ID", pb.upiId ? <span key="u" className="font-mono">{pb.upiId}</span> : "Not set"],
                      ["Account Holder", pb.payments.bank.holder ?? null],
                      ["Bank", pb.payments.bank.bankName ?? null],
                      ["Account Number", pb.payments.bank.accountNumber ? <span key="a" className="font-mono">{pb.payments.bank.accountNumber}</span> : null],
                      ["IFSC", pb.payments.bank.ifsc ? <span key="i" className="font-mono">{pb.payments.bank.ifsc}</span> : null],
                      ["Accepts", pb.payments.methods.length ? pb.payments.methods.join(", ") : null],
                    ]}
                  />
                  {pb.upiId && (
                    <div>
                      <CopyButton value={pb.upiId} label="Copy UPI ID" />
                    </div>
                  )}
                  <p className="text-xs text-muted-foreground">From {pb.name}, the primary branch. Invoices show these details for payment.</p>
                  {can(ctx.access, "branches") && (
                    <Link href={`/branches/${pb.id}`} className="text-sm text-primary hover:underline">
                      Edit Payment Details
                    </Link>
                  )}
                </>
              ) : (
                <p className="text-sm text-muted-foreground">Add a primary branch to set UPI and bank details.</p>
              )}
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
                  ["Business Name", g.legalName ?? null],
                  ["Business Type", GARAGE_TYPE_LABELS[g.type]],
                  ["GSTIN", g.gstin ? <span key="g" className="font-mono">{g.gstin}</span> : null],
                  [
                    "Registered Address",
                    pb ? <span key="a" className="whitespace-normal">{[pb.addressLine1, pb.addressLine2, pb.cityName, [pb.stateName, pb.pincode].filter(Boolean).join(" ")].filter(Boolean).join(", ")}</span> : null,
                  ],
                ]}
              />
              <p className="mt-3 text-xs text-muted-foreground">
                Change the business name and GSTIN in Settings and the address on the primary branch. GSTIN and address need CarVolf approval.
              </p>
              {pb && can(ctx.access, "branches") && (
                <Link href={`/branches/${pb.id}`} className="mt-2 inline-block text-sm text-primary hover:underline">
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
