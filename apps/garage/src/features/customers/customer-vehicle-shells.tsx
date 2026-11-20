"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { useUnsavedChanges } from "@/components/forms/use-unsaved-changes";
import type { VehicleMasterOptions } from "@/features/master/vehicle-master";
import type { LocationOptions } from "@/features/master/locations";
import type { OwnerOption } from "@/features/vehicles/schemas";
import { customerVehicleFormOptions } from "./customer-vehicle-actions";
import { CustomerVehicleForm } from "./customer-vehicle-form";
import type { CustomerVehicleResult } from "./customer-vehicle-schema";

/** Full page (/vehicles/new): saves, then opens the customer's profile. */
export function CustomerVehiclePage(props: { master: VehicleMasterOptions; locations: LocationOptions; initialCustomer: OwnerOption | null; canCreateCustomer: boolean }) {
  const router = useRouter();
  const [dirty, setDirty] = useState(false);
  const unsaved = useUnsavedChanges(dirty);
  return (
    <>
      <CustomerVehicleForm
        {...props}
        onDirtyChange={setDirty}
        onSaved={(r) => {
          unsaved.markSaved();
          router.push(`/customers/${r.customerId}`);
        }}
        footer={(pending) => (
          <div className="flex justify-end gap-2">
            <Button variant="transparent" nativeButton={false} render={<Link href="/vehicles" />}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : "Add Customer & Vehicle"}
            </Button>
          </div>
        )}
      />
      {unsaved.dialog}
    </>
  );
}

/**
 * The same form in a side sheet, for screens that need a new customer without leaving
 * (Check-In, Service Order, Invoice). Loads the vehicle and location lists when it opens and
 * hands the new customer and vehicle back through `onSaved`.
 */
export function CustomerVehicleSheet({
  open,
  onOpenChange,
  onSaved,
  canCreateCustomer,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: (r: CustomerVehicleResult) => void;
  canCreateCustomer: boolean;
}) {
  const [options, setOptions] = useState<{ master: VehicleMasterOptions; locations: LocationOptions } | null>(null);
  const [dirty, setDirty] = useState(false);
  const unsaved = useUnsavedChanges(open && dirty);
  const close = unsaved.guardOpenChange(onOpenChange);

  useEffect(() => {
    if (!open || options) return;
    void customerVehicleFormOptions().then((r) => {
      if (r.ok) setOptions(r.data);
      else toast.error(r.message);
    });
  }, [open, options]);

  return (
    <Sheet open={open} onOpenChange={close}>
      <SheetContent className="w-full overflow-y-auto [--sheet-width:760px]">
        <SheetHeader>
          <SheetTitle>Add Customer & Vehicle</SheetTitle>
          <SheetDescription>Search the name first: picking an existing customer adds only the vehicle.</SheetDescription>
        </SheetHeader>
        <div className="px-6 pb-6">
          {options ? (
            <CustomerVehicleForm
              id="customer-vehicle-sheet-form"
              compact
              master={options.master}
              locations={options.locations}
              canCreateCustomer={canCreateCustomer}
              onDirtyChange={setDirty}
              onSaved={(r) => {
                unsaved.markSaved();
                onSaved(r);
                onOpenChange(false);
              }}
              footer={() => null}
            />
          ) : (
            <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading the form">
              {Array.from({ length: 6 }, (_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          )}
        </div>
        <SheetFooter className="flex-row justify-end gap-2 hairline-t border-ui-border-base">
          <Button type="button" variant="transparent" onClick={() => close(false)}>
            Cancel
          </Button>
          <Button type="submit" form="customer-vehicle-sheet-form" disabled={!options}>
            Add Customer & Vehicle
          </Button>
        </SheetFooter>
        {unsaved.dialog}
      </SheetContent>
    </Sheet>
  );
}
