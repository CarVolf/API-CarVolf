"use client";

import { useState } from "react";
import Link from "next/link";
import { ClipboardList, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { createPoForShortages, removeLine } from "./actions";
import { useSheetAction } from "./sheet-actions";

/** Row action: remove an un-fitted line (its reservation goes back to stock). */
export function RemoveLineButton({ woId, lineId, description }: { woId: string; lineId: string; description: string }) {
  const [open, setOpen] = useState(false);
  const { pending, run } = useSheetAction();
  return (
    <>
      <Button variant="transparent" size="icon" aria-label={`Remove ${description}`} onClick={() => setOpen(true)}>
        <Trash2 />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Remove {description}?</DialogTitle>
            <DialogDescription>Any stock reserved for it goes back to the store. The estimate isn&apos;t changed.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="transparent" />}>Keep</DialogClose>
            <Button variant="danger" disabled={pending} onClick={() => run(() => removeLine(woId, lineId), () => setOpen(false))}>
              Remove
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Raise a draft PO for the pending shortfalls. */
export function CreatePoButton({ woId, pendingCount }: { woId: string; pendingCount: number }) {
  const [open, setOpen] = useState(false);
  const [created, setCreated] = useState<{ id: string; number: string } | null>(null);
  const { pending, run } = useSheetAction();
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        <ClipboardList />
        Create PO
      </Button>
      <Dialog
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) setCreated(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{created ? `${created.number} saved as a draft` : "Create a purchase order?"}</DialogTitle>
            <DialogDescription>
              {created
                ? "Review and place it with the supplier from Purchase Orders. When the parts arrive, they're reserved for this job sheet automatically."
                : `A draft PO goes to the default supplier for the short quantity of ${pendingCount === 1 ? "the pending part" : `${pendingCount} pending parts`}, delivered to this branch.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            {created ? (
              <Button nativeButton={false} render={<Link href={`/inventory/purchase-orders/${created.id}`} />}>
                Open {created.number}
              </Button>
            ) : (
              <>
                <DialogClose render={<Button variant="transparent" />}>Cancel</DialogClose>
                <Button
                  disabled={pending}
                  onClick={() =>
                    run(async () => {
                      const r = await createPoForShortages(woId);
                      if (r.ok) setCreated(r.data);
                      return r;
                    })
                  }
                >
                  Create PO
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
