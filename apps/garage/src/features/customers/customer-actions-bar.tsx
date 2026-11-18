"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Archive, MessageCircle, Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { LocationOptions } from "@/features/master/locations";
import { archiveCustomer } from "./actions";
import { CustomerForm } from "./customer-form";
import type { CustomerInput } from "./schemas";
import { Presence } from "@/components/ui/presence";

/** "Add Customer" on Vehicles & Customers, for a customer with no vehicle yet (e.g. a counter sale). `defaultOpen` opens it on arrival (?new=1). */
export function AddCustomerButton({ locations, defaultOpen = false, variant = "primary" }: { locations: LocationOptions; defaultOpen?: boolean; variant?: "primary" | "secondary" }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <>
      <Button variant={variant} onClick={() => setOpen(true)}>
        <Plus />
        Add Customer
      </Button>
      <Presence open={open}>{(o) => <CustomerForm open={o} onOpenChange={setOpen} locations={locations} />}</Presence>
    </>
  );
}

/** Profile header actions: WhatsApp, Edit, Add Vehicle, Archive — each shown only with the right. */
export function CustomerProfileActions({
  customerId,
  name,
  whatsapp,
  defaults,
  locations,
  can,
}: {
  customerId: string;
  name: string;
  whatsapp: string | null;
  defaults: Partial<CustomerInput>;
  locations: LocationOptions;
  can: { edit: boolean; archive: boolean; addVehicle: boolean };
}) {
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  return (
    <>
      {whatsapp && (
        <Button
          variant="secondary"
          nativeButton={false}
          render={<a href={`https://wa.me/${whatsapp.replace(/^\+/, "")}`} target="_blank" rel="noreferrer" />}
        >
          <MessageCircle />
          WhatsApp
        </Button>
      )}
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
      {can.addVehicle && (
        <Button onClick={() => router.push(`/vehicles/new?customer=${customerId}`)}>
          <Plus />
          Add Vehicle
        </Button>
      )}
      <Presence open={editOpen}>{(o) => <CustomerForm open={o} onOpenChange={setEditOpen} locations={locations} customerId={customerId} defaults={defaults} />}</Presence>
      <Dialog open={archiveOpen} onOpenChange={setArchiveOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Archive {name}?</DialogTitle>
            <DialogDescription>
              They&apos;ll be hidden from lists and search. Their vehicles, jobs and invoices stay on record.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="transparent" />}>Cancel</DialogClose>
            <Button
              variant="danger"
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  const r = await archiveCustomer(customerId);
                  if (!r.ok) {
                    toast.error(r.message);
                    return;
                  }
                  toast.success(r.message);
                  router.push("/vehicles");
                })
              }
            >
              Archive Customer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
