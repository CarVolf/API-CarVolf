"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Presence } from "@/components/ui/presence";
import { deletePlanAction } from "./actions";

/**
 * Edit and Delete on a plans row (Super Admin). Edit opens the plan dialog through ?edit=.
 * A plan garages are or were on can't be deleted (subscription history); the dialog says why.
 */
export function PlanRowMenu({ planId, planName, liveGarages, everUsed }: { planId: string; planName: string; liveGarages: number; everUsed: boolean }) {
  const router = useRouter();
  const [removing, setRemoving] = useState(false);
  const [pending, startTransition] = useTransition();
  const blocked = liveGarages
    ? `${liveGarages} ${liveGarages === 1 ? "garage is" : "garages are"} on ${planName}. Move ${liveGarages === 1 ? "it" : "them"} to another plan first, or edit the plan and set it Inactive.`
    : everUsed
      ? `Garages have been on ${planName} before, and their subscription history points at it. Edit the plan and set it Inactive instead.`
      : null;

  return (
    <span className="flex justify-end gap-0.5">
      <Button size="icon-sm" variant="ghost" aria-label={`Edit ${planName}`} onClick={() => router.push(`/admin/plans?edit=${planId}`, { scroll: false })}>
        <Pencil />
      </Button>
      <Button size="icon-sm" variant="ghost" aria-label={`Delete ${planName}`} onClick={() => setRemoving(true)}>
        <Trash2 />
      </Button>
      <Presence open={removing}>
        {(o) => (
          <Dialog open={o} onOpenChange={setRemoving}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{blocked ? `${planName} can't be deleted` : `Delete plan ${planName}?`}</DialogTitle>
                <DialogDescription>{blocked ?? "No garage has ever been on it. Its plan access and plan services are deleted with it. This can't be undone."}</DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <DialogClose asChild>
                  <Button variant="ghost">{blocked ? "Close" : "Cancel"}</Button>
                </DialogClose>
                {blocked ? (
                  <Button variant="outline" onClick={() => router.push(`/admin/plans?edit=${planId}`, { scroll: false })}>
                    Edit Plan
                  </Button>
                ) : (
                  <Button
                    variant="destructive"
                    disabled={pending}
                    onClick={() =>
                      startTransition(async () => {
                        const r = await deletePlanAction(planId);
                        if (!r.ok) {
                          toast.error(r.message);
                          return;
                        }
                        toast.success(r.message);
                        setRemoving(false);
                        router.refresh();
                      })
                    }
                  >
                    {pending ? "Deleting…" : "Delete Plan"}
                  </Button>
                )}
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
      </Presence>
    </span>
  );
}
