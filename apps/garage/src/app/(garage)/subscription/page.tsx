import type { Metadata } from "next";
import { connection } from "next/server";
import { Clock } from "lucide-react";
import { DetailList } from "@/components/layout/detail-list";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PlanPicker } from "@/features/subscription/plan-picker";
import { getSubscriptionOverview } from "@/features/subscription/queries";
import { CYCLE_LABELS, daysUntil, periodPrice } from "@/features/subscription/rules";
import { UsageMeters } from "@/features/subscription/usage-meters";
import { can } from "@/lib/access";
import { formatDate, formatINR } from "@/lib/format";
import { requireModule } from "@/server/auth/session";
import { subscriptionStatus, activeState } from "@/config/status";
import { SectionTabs } from "@/components/layout/section-tabs";

export const metadata: Metadata = { title: "Subscription" };

const UNIT_LABELS: Record<string, string> = { month: "a month", booking: "a booking", user: "a user a month", branch: "a branch a month", credit_pack: "a credit pack", gb: "a GB a month" };

export default async function SubscriptionPage() {
  const ctx = await requireModule("subscription");
  await connection(); // usage "this month" and trial days left depend on today
  const data = await getSubscriptionOverview();
  const { live, usage, plans, addons, pendingRequest } = data;
  const canSwitch = can(ctx.access, "subscription", "settings");
  const daysLeft = live?.trialEndsAt ? daysUntil(live.trialEndsAt) : null;
  const tag = live ? subscriptionStatus[live.status]! : null;
  // Older rows (the seed) have no stored price; fall back to the plan's list price.
  const periodAmount = live ? (live.price ?? periodPrice(live, live.cycle)) : null;

  return (
    <>
      <PageHeader title="Subscription" description={`${data.garageName}'s CarVolf plan, usage and add-ons.`} />
      <SectionTabs entry="settings" access={ctx.access} label="Settings" />
      <div className="flex flex-col gap-6">
        {pendingRequest && (
          <div role="status" className="flex items-start gap-3 rounded-inner hairline border-ui-tag-orange-border bg-ui-tag-orange-bg p-3 txt-compact-small text-ui-tag-orange-text">
            <Clock className="mt-0.5 size-4 shrink-0" aria-hidden />
            <p>
              Request for {pendingRequest.planName} ({CYCLE_LABELS[pendingRequest.cycle].toLowerCase()}) sent {formatDate(pendingRequest.createdAt)}. CarVolf will contact you to arrange
              payment. Choosing another plan replaces this request.
            </p>
          </div>
        )}

        <div className="grid items-start gap-4 lg:grid-cols-[320px_1fr]">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center justify-between gap-2">
                Current Plan
                {tag && <Badge color={tag.color}>{tag.label}</Badge>}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {live ? (
                <DetailList
                  columns={1}
                  items={[
                    ["Plan", `${live.planName} · ${CYCLE_LABELS[live.cycle]}`],
                    ["Price This Period", periodAmount == null ? "Custom" : formatINR(periodAmount / 100)],
                    [live.status === "trialing" ? "Trial Ends" : "Renews", `${formatDate(live.currentPeriodEnd)}${daysLeft != null && live.status === "trialing" ? (daysLeft > 0 ? ` · ${daysLeft} days left` : " · ended") : ""}`],
                  ]}
                />
              ) : (
                <p className="txt-compact-small text-ui-fg-subtle">No live plan. Only Overview, Garage Profile, Settings and Subscription are open. Choose a plan below.</p>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Usage</CardTitle>
              <CardDescription>Months run on India time.</CardDescription>
            </CardHeader>
            <CardContent>
              <UsageMeters usage={usage} limits={live} />
            </CardContent>
          </Card>
        </div>

        <PlanPicker
          plans={plans}
          current={live ? { planId: live.planId, cycle: live.cycle, prices: { priceMonthly: live.priceMonthly, priceYearly: live.priceYearly } } : null}
          usage={usage}
          canSwitch={canSwitch}
        />
        <p className="txt-compact-small text-ui-fg-muted">
          {canSwitch
            ? "Moving to a cheaper plan within its limits takes effect now. Upgrades and yearly billing go to CarVolf as a request; online payment arrives in R2."
            : "Only someone with Subscription settings rights (usually the Garage Admin) can change the plan."}
        </p>

        <Card className="gap-0 pb-0">
          <CardHeader className="pb-3">
            <CardTitle>Add-ons</CardTitle>
            <CardDescription>Ask CarVolf to add any of these to your garage.</CardDescription>
          </CardHeader>
          {addons.length === 0 ? (
            <p className="hairline-t border-ui-border-base px-4 py-4 txt-compact-small text-ui-fg-muted">No add-ons available yet.</p>
          ) : (
            <ul>
              {addons.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 hairline-t border-ui-border-base px-4 py-3">
                  <span className="txt-compact-small text-ui-fg-base">{a.name}</span>
                  <span className="flex items-center gap-3">
                    {a.active > 0 && <Badge color={activeState.active.color}>{a.active > 1 ? `${activeState.active.label} · ${a.active}` : activeState.active.label}</Badge>}
                    <span className="txt-compact-small txt-numeric text-ui-fg-subtle">
                      {formatINR(a.price / 100)} {UNIT_LABELS[a.unit] ?? `per ${a.unit}`}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
