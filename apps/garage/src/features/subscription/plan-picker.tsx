"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";
import { switchPlan } from "./actions";
import type { PlanCard } from "./queries";
import {
  bestYearlySaving,
  classifySwitch,
  CYCLE_LABELS,
  limitBreaches,
  monthlyEquivalent,
  periodPrice,
  planLimitsText,
  yearlySavingPercent,
  type BillingCycle,
  type CurrentPlan,
  type Usage,
} from "./rules";
import { planBadge } from "@/config/status";
import { segmentedItem, segmentedItemActive, segmentedTrack } from "@/components/ui/segmented";
import { useKept } from "@/components/ui/presence-for";

const rupees = (paise: number) => formatINR(paise / 100);
const MODULES_SHOWN = 8;

export function PlanPicker({
  plans,
  current,
  usage,
  canSwitch,
}: {
  plans: PlanCard[];
  current: CurrentPlan;
  usage: Usage;
  canSwitch: boolean;
}) {
  const router = useRouter();
  const [cycle, setCycle] = useState<BillingCycle>(current?.cycle ?? "monthly");
  const [confirm, setConfirm] = useState<{ plan: PlanCard; kind: "immediate" | "request" } | null>(null);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const saving = bestYearlySaving(plans);

  function submit() {
    if (!confirm) return;
    setError(null);
    startTransition(async () => {
      const r = await switchPlan({ planId: confirm.plan.id, cycle });
      if (!r.ok) {
        setError(r.message);
        return;
      }
      toast.success(r.message);
      setConfirm(null);
      router.refresh();
    });
  }

  // Keep showing the last value while the dialog fades out after it is cleared.
  const keptConfirm = useKept(confirm);
  return (
    <section className="flex flex-col gap-4" aria-labelledby="plans-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="plans-heading" className="h2-core text-ui-fg-base">
          Plans
        </h2>
        <div role="radiogroup" aria-label="Billing cycle" className={segmentedTrack}>
          {(["monthly", "yearly"] as const).map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={cycle === c}
              onClick={() => setCycle(c)}
              className={cn(segmentedItem, cycle === c && segmentedItemActive)}
            >
              {CYCLE_LABELS[c]}
              {c === "yearly" && saving ? <span className="txt-compact-xsmall text-ui-tag-green-text">Save up to {saving}%</span> : null}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {plans.map((p) => {
          const month = monthlyEquivalent(p, cycle);
          const kind = classifySwitch(current, { planId: p.id, prices: p }, cycle);
          const breaches = kind === "immediate" ? limitBreaches(usage, p) : [];
          const isCurrent = kind === "same";
          const planSaving = cycle === "yearly" ? yearlySavingPercent(p) : null;
          return (
            <Card key={p.id} className={cn(isCurrent && "border-ui-border-interactive")}>
              <CardHeader>
                <CardTitle className="flex items-center justify-between gap-2">
                  {p.name}
                  {isCurrent ? <Badge color={planBadge.current.color}>{planBadge.current.label}</Badge> : p.isPopular ? <Badge color={planBadge.popular.color}>{planBadge.popular.label}</Badge> : null}
                </CardTitle>
                <div>
                  {month == null ? (
                    <p className="h2-core text-ui-fg-base">Custom</p>
                  ) : (
                    <p className="h2-core txt-numeric text-ui-fg-base">
                      {month === 0 ? "Free" : rupees(month)}
                      {month > 0 && <span className="txt-compact-small text-ui-fg-muted"> / month</span>}
                    </p>
                  )}
                  <p className="txt-compact-xsmall text-ui-fg-muted">
                    {month == null
                      ? "Priced for your garage"
                      : cycle === "yearly" && month > 0
                        ? `${rupees(periodPrice(p, cycle)!)} billed yearly${planSaving ? ` · saves ${planSaving}%` : ""}`
                        : month > 0
                          ? "Billed monthly"
                          : "No payment needed"}
                  </p>
                </div>
              </CardHeader>
              <CardContent className="flex flex-1 flex-col gap-3">
                <p className="txt-compact-small text-ui-fg-subtle">
                  {planLimitsText(p)}
                </p>
                <ul className="flex flex-col gap-1.5">
                  {p.modules.slice(0, MODULES_SHOWN).map((m) => (
                    <li key={m} className="flex items-center gap-2 txt-compact-small text-ui-fg-base">
                      <Check className="size-3.5 text-ui-fg-interactive" aria-hidden />
                      {m}
                    </li>
                  ))}
                  {p.modules.length > MODULES_SHOWN && <li className="txt-compact-small text-ui-fg-muted">and {p.modules.length - MODULES_SHOWN} more</li>}
                </ul>
                {breaches.length > 0 && <p className="txt-compact-xsmall text-ui-fg-error">Over this plan&apos;s limits: {breaches.join(", ")}.</p>}
              </CardContent>
              {canSwitch && (
                <CardFooter>
                  <Button
                    className="w-full"
                    variant={isCurrent ? "secondary" : kind === "request" ? "primary" : "secondary"}
                    disabled={isCurrent || breaches.length > 0}
                    onClick={() => !isCurrent && setConfirm({ plan: p, kind: kind as "immediate" | "request" })}
                  >
                    {isCurrent ? "Current Plan" : kind === "request" ? `Request ${p.name}` : `Switch to ${p.name}`}
                  </Button>
                </CardFooter>
              )}
            </Card>
          );
        })}
      </div>

      <Dialog
        open={confirm !== null}
        onOpenChange={(o) => {
          if (!o) {
            setConfirm(null);
            setError(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {keptConfirm?.kind === "request" ? "Request" : "Switch to"} {keptConfirm?.plan.name} ({CYCLE_LABELS[cycle].toLowerCase()})?
            </DialogTitle>
            <DialogDescription>
              {keptConfirm?.kind === "request"
                ? "CarVolf gets your request and contacts you to arrange payment. Online payment arrives in R2. Your current plan stays until then."
                : "Takes effect now. Modules not in the new plan are hidden for everyone at the garage; your records are kept."}
            </DialogDescription>
          </DialogHeader>
          <form
            id="switch-plan-form"
            method="post"
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            {error && (
              <p role="alert" className="txt-compact-small text-ui-fg-error">
                {error}
              </p>
            )}
          </form>
          <DialogFooter>
            <DialogClose render={<Button variant="transparent" />}>Cancel</DialogClose>
            <Button type="submit" form="switch-plan-form" disabled={pending}>
              {keptConfirm?.kind === "request" ? "Send Request" : "Switch Plan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
