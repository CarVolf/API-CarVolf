import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { and, count, eq, gte, isNull, lte } from "drizzle-orm";
import { ChevronRight } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PLATFORM_AREAS, type PlatformArea } from "@/config/modules";
import { db } from "@/server/db";
import { garage, garageChangeRequest, garageSubscription, plan, serviceMaster, vehicleMake } from "@/server/db/schema";
import { requirePlatform } from "@/server/auth/session";
import { formatNumber } from "@/lib/format";

export const metadata: Metadata = { title: "Platform Console" };

const DAY = 24 * 60 * 60 * 1000;
const n = (rows: { n: number }[]) => rows[0]?.n ?? 0;

export default async function AdminHome() {
  const ctx = await requirePlatform();
  await connection(); // "trials ending in 7 days" is relative to now
  const can = (area: PlatformArea) => ctx.platform.areas.includes(area);
  const now = new Date();
  const liveGarage = isNull(garage.deletedAt);

  const [garages, active, pendingGarages, approvals, trialsEnding, plans, makes, services] = await Promise.all([
    can("garages") ? db.select({ n: count() }).from(garage).where(liveGarage).then(n) : null,
    can("garages") ? db.select({ n: count() }).from(garage).where(and(liveGarage, eq(garage.status, "active"))).then(n) : null,
    can("garages") ? db.select({ n: count() }).from(garage).where(and(liveGarage, eq(garage.status, "pending"))).then(n) : null,
    // tenant-scope: console overview: pending change requests across every garage
    can("approvals") ? db.select({ n: count() }).from(garageChangeRequest).where(eq(garageChangeRequest.status, "pending")).then(n) : null,
    can("garages")
      ? db
          .select({ n: count() })
          .from(garageSubscription)
          .innerJoin(garage, eq(garage.id, garageSubscription.garageId))
          .where(and(liveGarage, eq(garageSubscription.status, "trialing"), gte(garageSubscription.trialEndsAt, now), lte(garageSubscription.trialEndsAt, new Date(now.getTime() + 7 * DAY))))
          .then(n)
      : null,
    can("plans") ? db.select({ n: count() }).from(plan).then(n) : null,
    can("vehicle_master") ? db.select({ n: count() }).from(vehicleMake).then(n) : null,
    can("service_master") ? db.select({ n: count() }).from(serviceMaster).then(n) : null,
  ]);

  const stats = [
    { label: "Total Garages", value: garages, href: "/admin/garages" },
    { label: "Active Garages", value: active, href: "/admin/garages?status=active" },
    { label: "Pending Approvals", value: approvals, href: "/admin/approvals" },
    { label: "Plans", value: plans, href: "/admin/plans" },
    { label: "Vehicle Makes", value: makes, href: "/admin/master/vehicles" },
    { label: "Master Services", value: services, href: "/admin/master/services" },
  ].filter((s): s is { label: string; value: number; href: string } => s.value !== null);

  const attention = [
    { label: "Change requests waiting for approval", value: approvals, href: "/admin/approvals" },
    { label: "Garages waiting to be activated", value: pendingGarages, href: "/admin/garages?status=pending" },
    { label: "Trials ending in the next 7 days", value: trialsEnding, href: "/admin/garages?status=trial" },
  ].filter((a): a is { label: string; value: number; href: string } => a.value !== null && a.value > 0);
  const watched = [approvals, pendingGarages, trialsEnding].some((v) => v !== null);

  return (
    <>
      <PageHeader title="Platform Console" description={ctx.platform.role === "super_admin" ? "Super Admin · every area" : `Admin · ${ctx.platform.areas.length} of ${PLATFORM_AREAS.length} areas`} />
      {stats.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
          {stats.map((s) => (
            <Link key={s.label} href={s.href} className="rounded-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ui-border-interactive">
              <Card size="sm" className="h-full hover:bg-ui-bg-base-hover">
                <CardHeader>
                  <CardDescription>{s.label}</CardDescription>
                  <CardTitle className="h1-core txt-numeric">{formatNumber(s.value)}</CardTitle>
                </CardHeader>
              </Card>
            </Link>
          ))}
        </div>
      )}
      {watched && (
        <section aria-labelledby="attention-heading" className="mt-6">
          <h2 id="attention-heading" className="mb-3 h2-core text-ui-fg-base">
            Needs Attention
          </h2>
          <Card className="gap-0 py-0">
            {attention.length === 0 ? (
              <p className="px-4 py-4 txt-compact-medium text-ui-fg-subtle">Nothing waiting. No pending approvals, activations or trials ending this week.</p>
            ) : (
              <ul>
                {attention.map((a) => (
                  <li key={a.label} className="hairline-b border-ui-border-base last:border-0">
                    <Link href={a.href} className="flex min-h-12 items-center justify-between gap-3 px-4 py-3 txt-compact-medium hover:bg-ui-bg-base-hover">
                      <span>{a.label}</span>
                      <span className="flex items-center gap-2">
                        <span className="txt-compact-medium-plus txt-numeric">{formatNumber(a.value)}</span>
                        <ChevronRight className="size-4 text-ui-fg-icon" aria-hidden />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </section>
      )}
    </>
  );
}
