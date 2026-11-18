"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Presence } from "@/components/ui/presence";
import { PresenceFor } from "@/components/ui/presence-for";
import type { BillingCycle } from "@/features/subscription/rules";
import { CancelSubscriptionDialog, ChangePlanDialog, ExtendTrialDialog } from "./garage-dialogs";
import type { ConsolePlan } from "./queries";

/** Change Plan · Extend Trial (trials only) · Cancel (live plans only) on the Subscription tab. */
export function SubscriptionActions({
  garage,
  plans,
  live,
}: {
  garage: { id: string; name: string };
  plans: ConsolePlan[];
  live: { planId: string; planName: string; cycle: BillingCycle; status: string } | null;
}) {
  const [open, setOpen] = useState<null | "plan" | "trial" | "cancel">(null);
  const close = (o: boolean) => !o && setOpen(null);
  return (
    <div className="flex flex-wrap gap-2">
      {live && (
        <Button variant="transparent" onClick={() => setOpen("cancel")}>
          Cancel Subscription
        </Button>
      )}
      {live?.status === "trialing" && (
        <Button variant="secondary" onClick={() => setOpen("trial")}>
          Extend Trial
        </Button>
      )}
      <Button onClick={() => setOpen("plan")}>{live ? "Change Plan" : "Start Plan"}</Button>
      <Presence open={open === "plan"}>
        {(o) => <ChangePlanDialog garage={garage} plans={plans} current={{ planId: live?.planId ?? null, cycle: live?.cycle ?? null }} open={o} onOpenChange={close} />}
      </Presence>
      <Presence open={open === "trial"}>{(o) => <ExtendTrialDialog garage={garage} open={o} onOpenChange={close} />}</Presence>
      <PresenceFor value={open === "cancel" ? live : null}>
        {(plan, o) => <CancelSubscriptionDialog garage={garage} planName={plan.planName} open={o} onOpenChange={close} />}
      </PresenceFor>
    </div>
  );
}
