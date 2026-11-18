"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Archive, Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { archiveSupplier } from "./actions";
import { SupplierForm } from "./supplier-form";
import type { SupplierInput } from "./schemas";
import { Presence } from "@/components/ui/presence";

export function AddSupplierButton({ canEditBank, variant = "primary" }: { canEditBank: boolean; variant?: "primary" | "secondary" }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant={variant} onClick={() => setOpen(true)}>
        <Plus />
        Add Supplier
      </Button>
      <Presence open={open}>{(o) => <SupplierForm open={o} onOpenChange={setOpen} canEditBank={canEditBank} />}</Presence>
    </>
  );
}

/** Supplier page header: Archive, Edit, Create PO — each shown only with the right. */
export function SupplierProfileActions({
  supplierId,
  name,
  openPos,
  defaults,
  can,
}: {
  supplierId: string;
  name: string;
  openPos: number;
  defaults: Partial<SupplierInput>;
  can: { edit: boolean; archive: boolean; createPo: boolean; editBank: boolean };
}) {
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(false);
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
      {can.createPo && (
        <Button nativeButton={false} render={<Link href={`/inventory/purchase-orders/new?supplier=${supplierId}`} />}>
          <Plus />
          Create PO
        </Button>
      )}
      <Presence open={editOpen}>{(o) => <SupplierForm open={o} onOpenChange={setEditOpen} supplierId={supplierId} defaults={defaults} canEditBank={can.editBank} />}</Presence>
      <Dialog open={archiveOpen} onOpenChange={setArchiveOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Archive {name}?</DialogTitle>
            <DialogDescription>
              {openPos > 0
                ? `${name} has ${openPos} open purchase order${openPos === 1 ? "" : "s"}. Receive or cancel them before archiving.`
                : "The supplier is hidden from lists and new purchase orders. Past purchase orders stay on record."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="transparent" />}>Cancel</DialogClose>
            <Button
              variant="danger"
              disabled={pending || openPos > 0}
              onClick={() =>
                startTransition(async () => {
                  const r = await archiveSupplier(supplierId);
                  if (!r.ok) {
                    toast.error(r.message);
                    return;
                  }
                  toast.success(r.message);
                  router.push("/inventory/suppliers");
                })
              }
            >
              Archive Supplier
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
