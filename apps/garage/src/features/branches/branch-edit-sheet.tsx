"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Pencil } from "lucide-react";
import { Button } from "@bms-carvolf/ui/button";
import { Input } from "@bms-carvolf/ui/input";
import { Separator } from "@bms-carvolf/ui/separator";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@bms-carvolf/ui/sheet";
import { FormCombobox, FormSelect } from "@/components/forms/fields";
import { FormField } from "@/components/forms/form-field";
import { useUnsavedChanges } from "@/components/forms/use-unsaved-changes";
import type { LocationOptions } from "@bms-carvolf/core/features/master/locations";
import { PendingChangeNote } from "@/features/settings/pending-change";
import { updateBranch } from "@bms-carvolf/core/features/branches/actions";
import { BRANCH_TYPE_OPTIONS, useCityReset } from "./form-options";
import { branchSchema, type BranchInput } from "@bms-carvolf/core/features/branches/schemas";
import { Presence } from "@bms-carvolf/ui/presence";

export type PendingNote = { requested: string; since: Date } | null;

type Props = {
  branchId: string;
  isPrimary: boolean;
  locations: LocationOptions;
  defaults: BranchInput;
  /** Masked saved account number ("•••• 1234"), shown as the placeholder. */
  maskedAccount: string;
  pending: { gstin: PendingNote; address: PendingNote };
};

export function BranchEditButton(props: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <Pencil />
        Edit Branch
      </Button>
      <Presence open={open}>{(o) => <BranchEditSheet {...props} open={o} onOpenChange={setOpen} />}</Presence>
    </>
  );
}

function BranchEditSheet({ branchId, isPrimary, locations, defaults, maskedAccount, pending, open, onOpenChange }: Props & { open: boolean; onOpenChange: (o: boolean) => void }) {
  const router = useRouter();
  const [saving, startTransition] = useTransition();
  const form = useForm<BranchInput>({
    resolver: zodResolver(branchSchema, undefined, { raw: true }) as never,
    defaultValues: defaults,
  });
  const { register, handleSubmit, setError, setValue, control, formState } = form;
  const errors = formState.errors;
  const unsaved = useUnsavedChanges(open && formState.isDirty && !saving);
  const close = unsaved.guardOpenChange(onOpenChange);
  const stateId = useWatch({ control, name: "stateId" });
  const stateOptions = useMemo(() => locations.states.map((st) => ({ value: st.id, label: st.name })), [locations.states]);
  const cityOptions = useMemo(
    () => locations.cities.filter((c) => c.stateId === stateId).map((c) => ({ value: c.id, label: c.name })),
    [locations.cities, stateId],
  );
  useCityReset(stateId, () => setValue("cityId", ""));
  const addressLocked = Boolean(pending.address);

  function submit(values: BranchInput) {
    startTransition(async () => {
      // Fields waiting for approval are locked; send the saved values so nothing new is requested.
      const payload: BranchInput = {
        ...values,
        ...(pending.gstin ? { gstin: defaults.gstin } : {}),
        ...(addressLocked
          ? { addressLine1: defaults.addressLine1, addressLine2: defaults.addressLine2, stateId: defaults.stateId, cityId: defaults.cityId, pincode: defaults.pincode }
          : {}),
      };
      const result = await updateBranch(branchId, payload);
      if (!result.ok) {
        for (const [field, messages] of Object.entries(result.fieldErrors ?? {})) setError(field as keyof BranchInput, { message: messages[0] });
        toast.error(result.message);
        return;
      }
      toast.success(result.message);
      onOpenChange(false);
      router.refresh();
    });
  }

  return (
    <Sheet open={open} onOpenChange={close}>
      <SheetContent className="w-full overflow-y-auto [--sheet-width:720px]">
        <SheetHeader>
          <SheetTitle>Edit Branch</SheetTitle>
          <SheetDescription>
            {isPrimary ? "GSTIN and registered address changes need CarVolf approval." : "GSTIN changes need CarVolf approval."}
          </SheetDescription>
        </SheetHeader>
        <form id="branch-form" method="post" onSubmit={handleSubmit(submit)} className="flex flex-col gap-5 px-6 pb-6" noValidate>
          <div className="grid gap-4 sm:grid-cols-[1fr_140px]">
            <FormField label="Branch Name" required error={errors.name?.message}>
              {(p) => <Input {...p} {...register("name")} />}
            </FormField>
            <FormField label="Code" required error={errors.code?.message}>
              {(p) => <Input {...p} {...register("code")} className="font-mono uppercase" maxLength={12} />}
            </FormField>
          </div>
          <FormField label="Branch Type" error={errors.type?.message}>
            {(p) => <FormSelect {...p} control={control} name="type" options={[{ value: "", label: "Not specified" }, ...BRANCH_TYPE_OPTIONS]} placeholder="Not specified" />}
          </FormField>

          <FormField label={isPrimary ? "Registered Address" : "Address"} error={errors.addressLine1?.message}>
            {(p) => <Input {...p} {...register("addressLine1")} placeholder="Plot, street" readOnly={addressLocked} />}
          </FormField>
          <Input aria-label="Address line 2" {...register("addressLine2")} placeholder="Area, landmark" readOnly={addressLocked} />
          <div className="grid gap-4 sm:grid-cols-3">
            <FormField label="State" error={errors.stateId?.message}>
              {(p) => <FormCombobox {...p} control={control} name="stateId" options={stateOptions} disabled={addressLocked} placeholder="Search state" />}
            </FormField>
            <FormField label="City" error={errors.cityId?.message}>
              {(p) => (
                <FormCombobox
                  {...p}
                  control={control}
                  name="cityId"
                  options={cityOptions}
                  disabled={addressLocked || !stateId}
                  placeholder={stateId ? "Search city" : "Choose a state first"}
                />
              )}
            </FormField>
            <FormField label="PIN Code" error={errors.pincode?.message}>
              {(p) => <Input {...p} {...register("pincode")} inputMode="numeric" maxLength={6} readOnly={addressLocked} />}
            </FormField>
          </div>
          {pending.address && <PendingChangeNote requested={pending.address.requested} since={pending.address.since} />}

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Phone" error={errors.phone?.message}>
              {(p) => <Input {...p} {...register("phone")} inputMode="tel" />}
            </FormField>
            <FormField label="Email" error={errors.email?.message}>
              {(p) => <Input {...p} {...register("email")} type="email" />}
            </FormField>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="UPI ID" error={errors.upiId?.message} help="Printed on invoices as a QR code for the balance due. Branches without one use the main branch's.">
              {(p) => <Input {...p} {...register("upiId")} placeholder="garage@okhdfcbank" autoCapitalize="none" />}
            </FormField>
            <FormField label="GSTIN" error={errors.gstin?.message}>
              {(p) => (
                <div className="flex flex-col gap-1.5">
                  <Input {...p} {...register("gstin")} className="font-mono uppercase" maxLength={15} readOnly={Boolean(pending.gstin)} />
                  {pending.gstin && <PendingChangeNote requested={pending.gstin.requested} since={pending.gstin.since} />}
                </div>
              )}
            </FormField>
          </div>

          <Separator />
          <p className="text-sm font-medium text-foreground">Bank Details</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Account Holder" error={errors.bank?.holder?.message}>
              {(p) => <Input {...p} {...register("bank.holder")} />}
            </FormField>
            <FormField label="Bank Name" error={errors.bank?.bankName?.message}>
              {(p) => <Input {...p} {...register("bank.bankName")} />}
            </FormField>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label="Account Number"
              error={errors.bank?.accountNumber?.message}
              help={maskedAccount ? `Saved: ${maskedAccount}. Leave blank to keep it.` : undefined}
            >
              {(p) => <Input {...p} {...register("bank.accountNumber")} inputMode="numeric" autoComplete="off" className="font-mono" placeholder={maskedAccount} />}
            </FormField>
            <FormField label="IFSC" error={errors.bank?.ifsc?.message}>
              {(p) => <Input {...p} {...register("bank.ifsc")} className="font-mono uppercase" maxLength={11} />}
            </FormField>
          </div>
        </form>
        <SheetFooter className="flex-row justify-end gap-2 border-t border-border">
          <Button type="button" variant="ghost" onClick={() => close(false)}>
            Cancel
          </Button>
          <Button type="submit" form="branch-form" disabled={saving}>
            {saving ? "Saving…" : "Save Changes"}
          </Button>
        </SheetFooter>
        {unsaved.dialog}
      </SheetContent>
    </Sheet>
  );
}
