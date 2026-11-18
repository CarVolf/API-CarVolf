import type { Metadata } from "next";
import Link from "next/link";
import { Layers, Plus } from "lucide-react";
import { EmptyState } from "@/components/layout/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatINR, formatNumber } from "@/lib/format";
import { requirePlatform } from "@/server/auth/session";
import { PlanDialogHost } from "@/features/platform/plans/plan-dialog";
import { PlanRowMenu } from "@/features/platform/plans/plan-row-menu";
import { PlansHeader } from "@/features/platform/plans/plans-nav";
import { listPlans } from "@/features/platform/plans/queries";
import { activeState, planBadge, visibilityState } from "@/config/status";

export const metadata: Metadata = { title: "Plans" };

const price = (paise: number | null) => (paise == null ? <span className="text-ui-fg-muted">Contact sales</span> : formatINR(paise / 100));
const limit = (n: number | null) => (n == null ? <span className="text-ui-fg-muted">Unlimited</span> : formatNumber(n));

export default async function PlansPage({ searchParams }: PageProps<"/admin/plans">) {
  const ctx = await requirePlatform("plans");
  const canEdit = ctx.platform.role === "super_admin";
  const sp = await searchParams;
  const plans = await listPlans();
  const edit = canEdit && typeof sp.edit === "string" ? sp.edit : null;
  const editing = edit && edit !== "new" ? (plans.find((p) => p.id === edit) ?? null) : null;
  const nextSortOrder = Math.min(99, plans.reduce((m, p) => Math.max(m, p.sortOrder + 1), 0));

  return (
    <>
      <PlansHeader
        canEdit={canEdit}
        description="What each plan costs and allows. Garages keep their current plan when you change it."
        actions={
          canEdit ? (
            <Button nativeButton={false} render={<Link href="/admin/plans?edit=new" scroll={false} />}>
              <Plus />
              Create Plan
            </Button>
          ) : undefined
        }
      />
      <div className="overflow-hidden rounded-card hairline border-ui-border-base bg-ui-bg-base">
        {plans.length === 0 ? (
          <EmptyState
            icon={Layers}
            title="No plans yet"
            description="Create the first plan so garages can be onboarded onto it."
            action={
              canEdit ? (
                <Button variant="secondary" nativeButton={false} render={<Link href="/admin/plans?edit=new" scroll={false} />}>
                  Create Plan
                </Button>
              ) : undefined
            }
          />
        ) : (
          <Table label="Plans">
            <TableHeader>
              <TableRow>
                <TableHead>Plan</TableHead>
                <TableHead className="text-right">Monthly</TableHead>
                <TableHead className="text-right">Yearly (Per Month)</TableHead>
                <TableHead className="text-right">Branches</TableHead>
                <TableHead className="text-right">Staff</TableHead>
                <TableHead className="text-right">Vehicles / Month</TableHead>
                <TableHead className="text-right">Trial</TableHead>
                <TableHead className="text-right">Live Garages</TableHead>
                <TableHead>Visibility</TableHead>
                {canEdit && (
                  <TableHead>
                    <span className="sr-only">Actions</span>
                  </TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {plans.map((p) => (
                <TableRow key={p.id}>
                  <TableCell>
                    <span className="flex flex-wrap items-center gap-2 txt-compact-medium-plus">
                      {p.name}
                      {p.isPopular && <Badge color={planBadge.popular.color}>{planBadge.popular.label}</Badge>}
                    </span>
                    <span className="block font-mono txt-compact-xsmall text-ui-fg-muted">{p.code}</span>
                  </TableCell>
                  <TableCell className="text-right txt-numeric whitespace-nowrap">{price(p.priceMonthly)}</TableCell>
                  <TableCell className="text-right txt-numeric whitespace-nowrap">{price(p.priceYearly)}</TableCell>
                  <TableCell className="text-right txt-numeric">{limit(p.maxBranches)}</TableCell>
                  <TableCell className="text-right txt-numeric">{limit(p.maxStaff)}</TableCell>
                  <TableCell className="text-right txt-numeric">{limit(p.maxVehiclesPerMonth)}</TableCell>
                  <TableCell className="text-right txt-numeric whitespace-nowrap">{p.trialDays ? `${p.trialDays} days` : "None"}</TableCell>
                  <TableCell className="text-right txt-numeric">{formatNumber(p.liveGarages)}</TableCell>
                  <TableCell>
                    {p.isActive ? (
                      <Badge color={visibilityState[p.isPublic ? "public" : "hidden"].color}>{visibilityState[p.isPublic ? "public" : "hidden"].label}</Badge>
                    ) : (
                      <Badge color={activeState.inactive.color}>{activeState.inactive.label}</Badge>
                    )}
                  </TableCell>
                  {canEdit && (
                    <TableCell className="py-1.5 text-right">
                      <PlanRowMenu planId={p.id} planName={p.name} />
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>
      <PlanDialogHost edit={edit} plan={editing} nextSortOrder={nextSortOrder} />
    </>
  );
}
