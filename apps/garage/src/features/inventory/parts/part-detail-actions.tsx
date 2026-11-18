"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Archive, Pencil, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { archivePart } from "./actions";
import { AdjustStockDialog } from "./adjust-stock-dialog";
import { PartForm } from "./part-form";
import type { AdjustablePart, PartFormOptions } from "./queries";
import type { PartInput } from "./schemas";
import { Presence } from "@/components/ui/presence";
import { PresenceFor } from "@/components/ui/presence-for";

/** Part page header: Archive, Edit, Adjust Stock — each only with its right. */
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
  /** Any branch holds stock for open job sheets; archive is blocked. */
  reserved: boolean;
  can: { edit: boolean; archive: boolean };
}) {
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(false);
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  return (
    <>
      {can.archive && (
        <Button variant="transparent" onClick={() => setArchiveOpen(true)}>
          <Archive />
          Archive
        </Button>
      )}
      {can.edit && (
        <Button variant="secondary" onClick={() => setEditOpen(true)}>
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
      <Dialog open={archiveOpen} onOpenChange={setArchiveOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Archive {name} ({partNumber})?
            </DialogTitle>
            <DialogDescription>
              {reserved
                ? "Stock of this part is reserved for open job sheets. Issue or release it before archiving."
                : "It will be hidden from the catalogue and pickers. Its stock ledger, purchase orders and invoices stay on record, and the part number can be reused."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="transparent" />}>Cancel</DialogClose>
            <Button
              variant="danger"
              disabled={pending || reserved}
              onClick={() =>
                startTransition(async () => {
                  const r = await archivePart(partId);
                  if (!r.ok) {
                    toast.error(r.message);
                    return;
                  }
                  toast.success(r.message);
                  router.push("/inventory/parts");
                })
              }
            >
              Archive Part
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
