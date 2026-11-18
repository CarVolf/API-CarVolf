"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, MoreHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Presence } from "@/components/ui/presence";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { PresenceFor } from "@/components/ui/presence-for";
import type { BillingCycle } from "@/features/subscription/rules";
import { ApproveDialog, ChangePlanDialog, StatusDialog } from "./garage-dialogs";
import type { ConsolePlan } from "./queries";
import type { GarageStatus } from "./schemas";

export type GarageMenuTarget = { id: string; name: string; status: GarageStatus; planId: string | null; cycle: BillingCycle | null };

/**
 * View · Change Plan · Approve (pending only) · Activate / Deactivate / Suspend · Features.
 * R1 has no "open as the garage": the detail page is the support view.
 */
export function GarageActionsMenu({ garage, plans, variant = "row" }: { garage: GarageMenuTarget; plans: ConsolePlan[]; variant?: "row" | "header" }) {
  const router = useRouter();
  const [dialog, setDialog] = useState<null | "plan" | "approve" | "active" | "inactive" | "suspended">(null);
  const usable = garage.status === "trial" || garage.status === "active";
  const close = (open: boolean) => !open && setDialog(null);

  return (
    <>
      <DropdownMenu>
        {variant === "row" ? (
          <DropdownMenuTrigger render={<Button variant="transparent" size="icon-small" aria-label={`Actions for ${garage.name}`} />}>
            <MoreHorizontal />
          </DropdownMenuTrigger>
        ) : (
          <DropdownMenuTrigger render={<Button variant="secondary" />}>
            Actions
            <ChevronDown />
          </DropdownMenuTrigger>
        )}
        <DropdownMenuContent align="end">
          {variant === "row" && <DropdownMenuItem onClick={() => router.push(`/admin/garages/${garage.id}`)}>View</DropdownMenuItem>}
          <DropdownMenuItem onClick={() => setDialog("plan")}>Change Plan</DropdownMenuItem>
          {garage.status === "pending" && <DropdownMenuItem onClick={() => setDialog("approve")}>Approve</DropdownMenuItem>}
          {(garage.status === "inactive" || garage.status === "suspended") && <DropdownMenuItem onClick={() => setDialog("active")}>Activate</DropdownMenuItem>}
          <DropdownMenuItem onClick={() => router.push(`/admin/features?garage=${garage.id}`)}>Features</DropdownMenuItem>
          {(usable || garage.status === "suspended") && <DropdownMenuSeparator />}
          {(usable || garage.status === "suspended") && (
            <DropdownMenuItem variant="destructive" onClick={() => setDialog("inactive")}>
              Deactivate
            </DropdownMenuItem>
          )}
          {usable && (
            <DropdownMenuItem variant="destructive" onClick={() => setDialog("suspended")}>
              Suspend
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <Presence open={dialog === "plan"}>{(o) => <ChangePlanDialog garage={garage} plans={plans} current={{ planId: garage.planId, cycle: garage.cycle }} open={o} onOpenChange={close} />}</Presence>
      <Presence open={dialog === "approve"}>{(o) => <ApproveDialog garage={garage} open={o} onOpenChange={close} />}</Presence>
      <PresenceFor value={dialog === "active" || dialog === "inactive" || dialog === "suspended" ? dialog : null}>
        {(status, o) => <StatusDialog garage={garage} status={status} open={o} onOpenChange={close} />}
      </PresenceFor>
    </>
  );
}
