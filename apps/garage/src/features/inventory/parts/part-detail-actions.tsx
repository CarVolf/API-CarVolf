"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Pencil, SlidersHorizontal, Trash2 } from "lucide-react";
import { Button } from "@bms-carvolf/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@bms-carvolf/ui/dialog";
import { deletePart } from "@bms-carvolf/core/features/inventory/parts/actions";
import { AdjustStockDialog } from "./adjust-stock-dialog";
import { PartForm } from "./part-form";
import type { AdjustablePart, PartFormOptions } from "@bms-carvolf/core/features/inventory/parts/queries";
import type { PartInput } from "@bms-carvolf/core/features/inventory/parts/schemas";
import { Presence } from "@bms-carvolf/ui/presence";
import { PresenceFor } from "@bms-carvolf/ui/presence-for";

/** Part page header: Delete, Edit, Adjust Stock — each only with its right. */
export function PartDetailActions({
  partId,
  name,
  partNumber,
  defaults,
  options,
  adjustable,
  branchName,
  reserved,
  can,
}: {
  partId: string;
  name: string;
  partNumber: string;
  defaults: PartInput;
  options: PartFormOptions;
  adjustable: AdjustablePart | null;
  branchName: string;
  /** Any branch holds stock for open job cards; delete is blocked. */
  reserved: boolean;
  can: { edit: boolean; delete: boolean };
}) {
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(false);
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  return (
    <>
      {can.delete && (
        <Button variant="ghost" onClick={() => setDeleteOpen(true)}>
          <Trash2 />
          Delete
        </Button>
      )}
      {can.edit && (
        <Button variant="outline" onClick={() => setEditOpen(true)}>
          <Pencil />
          Edit
        </Button>
      )}
      {can.edit && adjustable && (
        <Button onClick={() => setAdjustOpen(true)}>
          <SlidersHorizontal />
          Adjust Stock
        </Button>
      )}
      <Presence open={editOpen}>{(o) => <PartForm open={o} onOpenChange={setEditOpen} options={options} partId={partId} defaults={defaults} branchName={branchName} />}</Presence>
      <PresenceFor value={adjustOpen ? adjustable : null}>
        {(part, o) => <AdjustStockDialog open={o} onOpenChange={setAdjustOpen} parts={[part]} partId={partId} branchName={branchName} />}
      </PresenceFor>
      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Delete {name} ({partNumber})?
            </DialogTitle>
            <DialogDescription>
              {reserved
                ? "This part is on open job cards. Issue it or remove it from those job cards before deleting."
                : "This can\u2019t be undone. Its stock ledger and its lines on purchase orders are deleted too. Estimates, job cards and invoices keep the part\u2019s name."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild><Button variant="ghost">Cancel</Button></DialogClose>
            <Button
              variant="destructive"
              disabled={pending || reserved}
              onClick={() =>
                startTransition(async () => {
                  const r = await deletePart(partId);
                  if (!r.ok) {
                    toast.error(r.message);
                    return;
                  }
                  toast.success(r.message);
                  router.push("/inventory/parts");
                })
              }
            >
              Delete Part
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
