"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@bms-carvolf/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@bms-carvolf/ui/dialog";
import { deleteSupplier } from "@bms-carvolf/core/features/inventory/suppliers/actions";
import { SupplierForm } from "./supplier-form";
import type { SupplierInput } from "@bms-carvolf/core/features/inventory/suppliers/schemas";
import { Presence } from "@bms-carvolf/ui/presence";

export function AddSupplierButton({ canEditBank, variant = "default" }: { canEditBank: boolean; variant?: "default" | "outline" }) {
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

/** Supplier page header: Delete, Edit, Create PO — each shown only with the right. */
export function SupplierProfileActions({
  supplierId,
  name,
  openPos,
  defaults,
  can,
  openEdit = false,
}: {
  supplierId: string;
  name: string;
  openPos: number;
  defaults: Partial<SupplierInput>;
  can: { edit: boolean; delete: boolean; createPo: boolean; editBank: boolean };
  /** Open the edit form on arrival (the Edit button on the suppliers list links here with ?edit=1). */
  openEdit?: boolean;
}) {
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(openEdit && can.edit);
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
      {can.createPo && (
        <Button asChild><Link href={`/inventory/purchase-orders/new?supplier=${supplierId}`}><Plus />Create PO</Link></Button>
      )}
      <Presence open={editOpen}>{(o) => <SupplierForm open={o} onOpenChange={setEditOpen} supplierId={supplierId} defaults={defaults} canEditBank={can.editBank} />}</Presence>
      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete {name}?</DialogTitle>
            <DialogDescription>
              {openPos > 0
                ? `${name} has ${openPos} open purchase order${openPos === 1 ? "" : "s"}. Receive or cancel them before deleting.`
                : "The supplier is removed from your lists and new purchase orders. Past purchase orders and Part In entries keep its name."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild><Button variant="ghost">Cancel</Button></DialogClose>
            <Button
              variant="destructive"
              disabled={pending || openPos > 0}
              onClick={() =>
                startTransition(async () => {
                  const r = await deleteSupplier(supplierId);
                  if (!r.ok) {
                    toast.error(r.message);
                    return;
                  }
                  toast.success(r.message);
                  router.push("/inventory/suppliers");
                })
              }
            >
              Delete Supplier
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
