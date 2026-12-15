"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, MoreHorizontal } from "lucide-react";
import { Button } from "@bms-carvolf/ui/button";
import { Presence } from "@bms-carvolf/ui/presence";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@bms-carvolf/ui/dropdown-menu";
import { PresenceFor } from "@bms-carvolf/ui/presence-for";
import type { BillingCycle } from "@bms-carvolf/core/features/subscription/rules";
import { ApproveDialog, ChangePlanDialog, GarageLifecycleDialog, StatusDialog, type LifecycleMode } from "./garage-dialogs";
import type { ConsolePlan } from "@bms-carvolf/core/features/platform/garages/queries";
import type { GarageStatus } from "@bms-carvolf/core/features/platform/garages/schemas";

export type GarageMenuTarget = {
  id: string;
  name: string;
  code: string;
  status: GarageStatus;
  planId: string | null;
  cycle: BillingCycle | null;
  archivedAt?: Date | null;
};

/**
 * View · Change Plan · Approve (pending only) · Activate / Deactivate / Suspend · Features ·
 * Archive. An archived garage offers only Restore and Erase Permanently. Archive, Restore and
 * Erase show only for a Super Admin (the server checks too).
 * R1 has no "open as the garage": the detail page is the support view.
 */
export function GarageActionsMenu({
  garage,
  plans,
  superAdmin = false,
  variant = "row",
}: {
  garage: GarageMenuTarget;
  plans: ConsolePlan[];
  superAdmin?: boolean;
  variant?: "row" | "header";
}) {
  const router = useRouter();
  const [dialog, setDialog] = useState<null | "plan" | "approve" | "active" | "inactive" | "suspended">(null);
  const [lifecycle, setLifecycle] = useState<LifecycleMode | null>(null);
  const usable = garage.status === "trial" || garage.status === "active";
  const close = (open: boolean) => !open && setDialog(null);
  const closeLifecycle = (open: boolean) => !open && setLifecycle(null);
  // The detail page of an archived garage no longer exists: go to the archived list.
  const afterArchive = variant === "header" ? () => router.push("/admin/garages?status=archived") : undefined;
  const lifecycleDialog = (
    <PresenceFor value={lifecycle}>
      {(mode, o) => <GarageLifecycleDialog garage={garage} mode={mode} open={o} onOpenChange={closeLifecycle} onDone={mode === "archive" ? afterArchive : undefined} />}
    </PresenceFor>
  );

  if (garage.archivedAt) {
    if (!superAdmin) return null;
    return (
      <>
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label={`Actions for ${garage.name}`}><MoreHorizontal /></Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => setLifecycle("restore")}>Restore</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onClick={() => setLifecycle("erase")}>
              Erase Permanently
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        {lifecycleDialog}
      </>
    );
  }

  return (
    <>
      <DropdownMenu>
        {variant === "row" ? (
          <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label={`Actions for ${garage.name}`}><MoreHorizontal /></Button></DropdownMenuTrigger>
        ) : (
          <DropdownMenuTrigger asChild><Button variant="outline">Actions
            <ChevronDown /></Button></DropdownMenuTrigger>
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
          {superAdmin && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onClick={() => setLifecycle("archive")}>
                Archive
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <Presence open={dialog === "plan"}>{(o) => <ChangePlanDialog garage={garage} plans={plans} current={{ planId: garage.planId, cycle: garage.cycle }} open={o} onOpenChange={close} />}</Presence>
      <Presence open={dialog === "approve"}>{(o) => <ApproveDialog garage={garage} open={o} onOpenChange={close} />}</Presence>
      <PresenceFor value={dialog === "active" || dialog === "inactive" || dialog === "suspended" ? dialog : null}>
        {(status, o) => <StatusDialog garage={garage} status={status} open={o} onOpenChange={close} />}
      </PresenceFor>
      {lifecycleDialog}
    </>
  );
}
