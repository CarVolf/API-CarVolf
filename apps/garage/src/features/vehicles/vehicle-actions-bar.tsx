"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Archive, ClipboardPlus, Pencil, Plus, Power, QrCode, UserRoundPen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { VehicleMasterOptions } from "@/features/master/vehicle-master";
import { archiveVehicle, changeVehicleOwner, setVehicleStatus } from "./actions";
import { OwnerPicker } from "./owner-picker";
import { EditVehicleSheet } from "./vehicle-form";
import type { OwnerOption, VehicleInput } from "./schemas";
import { Presence } from "@/components/ui/presence";

/** "Add Vehicle" on the list page. */
/** Opens Add Vehicle, which asks for the owner first (an existing customer or a new one). */
export function AddVehicleButton() {
  return (
    <Button render={<Link href="/vehicles/new" />} nativeButton={false}>
      <Plus />
      Add Vehicle & Owner
    </Button>
  );
}

/** Profile header actions, each shown only with the right. Primary action (Create Job Card) last. */
export function VehicleProfileActions({
  vehicleId,
  registrationNo,
  status,
  owner,
  hasOpenJob,
  master,
  defaults,
  can,
}: {
  vehicleId: string;
  registrationNo: string;
  status: "active" | "inactive";
  owner: OwnerOption;
  hasOpenJob: boolean;
  master: VehicleMasterOptions;
  defaults: Partial<VehicleInput>;
  can: { edit: boolean; archive: boolean; createJob: boolean; createCustomer: boolean };
}) {
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(false);
  const [ownerOpen, setOwnerOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [newOwner, setNewOwner] = useState<OwnerOption | null>(null);
  const [pending, startTransition] = useTransition();

  function run(action: () => Promise<{ ok: boolean; message?: string }>, after?: () => void) {
    startTransition(async () => {
      const r = await action();
      if (!r.ok) {
        toast.error(r.message);
        return;
      }
      toast.success(r.message);
      if (after) after();
      else router.refresh();
    });
  }

  return (
    <>
      {can.archive && (
        <Button variant="transparent" onClick={() => setArchiveOpen(true)}>
          <Archive />
          Archive
        </Button>
      )}
      {can.edit && (
        <Button
          variant="transparent"
          disabled={pending}
          onClick={() => run(() => setVehicleStatus(vehicleId, status === "active" ? "inactive" : "active"))}
        >
          <Power />
          {status === "active" ? "Mark Inactive" : "Mark Active"}
        </Button>
      )}
      {can.edit && (
        <Button variant="secondary" onClick={() => setOwnerOpen(true)}>
          <UserRoundPen />
          Change Owner
        </Button>
      )}
      <Button variant="secondary" render={<Link href={`/vehicles/${vehicleId}/sticker`} />} nativeButton={false}>
        <QrCode />
        Print QR Sticker
      </Button>
      {can.edit && (
        <Button variant="secondary" onClick={() => setEditOpen(true)}>
          <Pencil />
          Edit
        </Button>
      )}
      {can.createJob && (
        <Button render={<Link href={`/check-in?vehicle=${vehicleId}`} />} nativeButton={false}>
          <ClipboardPlus />
          Create Job Card
        </Button>
      )}

      <Presence open={editOpen}>{(o) => <EditVehicleSheet open={o} onOpenChange={setEditOpen} master={master} vehicleId={vehicleId} defaults={defaults} />}</Presence>

      <Dialog
        open={ownerOpen}
        onOpenChange={(open) => {
          setOwnerOpen(open);
          if (!open) setNewOwner(null);
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Change Owner of {registrationNo}</DialogTitle>
            <DialogDescription>Current owner: {owner.name}. Past jobs stay with the vehicle; the ownership history keeps both names.</DialogDescription>
          </DialogHeader>
          <OwnerPicker value={newOwner} onChange={setNewOwner} canCreateCustomer={can.createCustomer} excludeId={owner.id} />
          <DialogFooter>
            <DialogClose render={<Button variant="transparent" />}>Cancel</DialogClose>
            <Button
              disabled={pending || !newOwner}
              onClick={() =>
                newOwner &&
                run(
                  () => changeVehicleOwner(vehicleId, { customerId: newOwner.id }),
                  () => {
                    setOwnerOpen(false);
                    setNewOwner(null);
                    router.refresh();
                  },
                )
              }
            >
              Change Owner
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={archiveOpen} onOpenChange={setArchiveOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Archive {registrationNo}?</DialogTitle>
            <DialogDescription>
              {hasOpenJob
                ? "This vehicle is in the workshop. Close its job before archiving."
                : "It will be hidden from lists and search. Its jobs and invoices stay on record."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="transparent" />}>Cancel</DialogClose>
            <Button variant="danger" disabled={pending || hasOpenJob} onClick={() => run(() => archiveVehicle(vehicleId), () => router.push("/vehicles"))}>
              Archive Vehicle
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
