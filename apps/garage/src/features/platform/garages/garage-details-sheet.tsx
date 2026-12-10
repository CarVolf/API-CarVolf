"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Pencil } from "lucide-react";
import { Button } from "@bms-carvolf/ui/button";
import { Input } from "@bms-carvolf/ui/input";
import { Presence } from "@bms-carvolf/ui/presence";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@bms-carvolf/ui/sheet";
import { FormField } from "@/components/forms/form-field";
import { ComboboxInput, FormSelect } from "@/components/forms/fields";
import { useUnsavedChanges } from "@/components/forms/use-unsaved-changes";
import { gstinChecksumValid } from "@bms-carvolf/core/lib/validation";
import type { LocationOptions } from "@bms-carvolf/core/features/master/locations";
import { saveGarageDetails } from "@bms-carvolf/core/features/platform/garages/actions";
import { GARAGE_TYPE_LABELS, GARAGE_TYPES, garageDetailsSchema, type GarageDetailsInput } from "@bms-carvolf/core/features/platform/garages/schemas";

const TYPE_OPTIONS = GARAGE_TYPES.map((t) => ({ value: t, label: GARAGE_TYPE_LABELS[t] }));

type Props = { garageId: string; garageCode: string; defaults: GarageDetailsInput; locations: LocationOptions };

/** "Edit Details" on the console garage page: opens the sheet. */
export function EditGarageDetailsButton(props: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        <Pencil />
        Edit Details
      </Button>
      <Presence open={open}>{(o) => <GarageDetailsSheet {...props} open={o} onOpenChange={setOpen} />}</Presence>
    </>
  );
}

function GarageDetailsSheet({ garageId, garageCode, defaults, locations, open, onOpenChange }: Props & { open: boolean; onOpenChange: (open: boolean) => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const form = useForm<GarageDetailsInput>({ resolver: zodResolver(garageDetailsSchema, undefined, { raw: true }) as never, defaultValues: defaults });
  const { register, handleSubmit, control, setError, setValue, getValues, formState } = form;
  const errors = formState.errors;
  const unsaved = useUnsavedChanges(open && formState.isDirty && !pending);
  const close = unsaved.guardOpenChange(onOpenChange);

  const stateId = useWatch({ control, name: "stateId" });
  const stateOptions = useMemo(() => locations.states.map((s) => ({ value: s.id, label: s.name })), [locations.states]);
  const cityOptions = useMemo(() => locations.cities.filter((c) => c.stateId === stateId).map((c) => ({ value: c.id, label: c.name })), [locations.cities, stateId]);

  /** Same GSTIN-to-state check as the onboarding wizard; the server repeats it. */
  function gstinMatchesState(): boolean {
    const { gstin, stateId: sid } = getValues();
    const st = locations.states.find((s) => s.id === sid);
    const g = (gstin ?? "").trim().toUpperCase();
    if (st && g && gstinChecksumValid(g) && g.slice(0, 2) !== st.gstCode) {
      setError("gstin", { message: `This GSTIN is registered in another state. GSTINs in ${st.name} start with ${st.gstCode}.` });
      return false;
    }
    return true;
  }

  function submit(values: GarageDetailsInput) {
    if (!gstinMatchesState()) return;
    startTransition(async () => {
      const r = await saveGarageDetails(garageId, values);
      if (!r.ok) {
        for (const [field, messages] of Object.entries(r.fieldErrors ?? {})) setError(field as keyof GarageDetailsInput, { message: messages[0] });
        toast.error(r.message);
        return;
      }
      toast.success(r.message);
      unsaved.markSaved();
      onOpenChange(false);
      router.refresh();
    });
  }

  return (
    <Sheet open={open} onOpenChange={close}>
      <SheetContent className="w-full overflow-y-auto [--sheet-width:640px]">
        <SheetHeader>
          <SheetTitle>Edit Details</SheetTitle>
          <SheetDescription>
            Saved straight away and recorded in the garage&apos;s history. The garage code <span className="font-mono">{garageCode}</span> can&apos;t change: it prefixes every Job ID.
          </SheetDescription>
        </SheetHeader>
        <form id="garage-details-form" method="post" onSubmit={handleSubmit(submit)} className="flex flex-col gap-5 px-6 pb-6" noValidate>
          <FormField label="Garage Name" required error={errors.name?.message}>
            {(p) => <Input {...p} {...register("name")} autoComplete="off" placeholder="Shree Ganesh Motors" />}
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Legal Name" error={errors.legalName?.message} help="As registered for GST. Printed on tax invoices.">
              {(p) => <Input {...p} {...register("legalName")} autoComplete="off" />}
            </FormField>
            <FormField label="Garage Type" required error={errors.type?.message}>
              {(p) => <FormSelect {...p} control={control} name="type" options={TYPE_OPTIONS} />}
            </FormField>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="GSTIN" error={errors.gstin?.message} help="Checked against the state below.">
              {(p) => <Input {...p} {...register("gstin")} className="font-mono uppercase" maxLength={15} autoComplete="off" placeholder="08ABCDE1234F1Z5" />}
            </FormField>
            <FormField label="PAN" error={errors.pan?.message}>
              {(p) => <Input {...p} {...register("pan")} className="font-mono uppercase" maxLength={10} autoComplete="off" />}
            </FormField>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Phone" required error={errors.phone?.message}>
              {(p) => <Input {...p} {...register("phone")} inputMode="tel" placeholder="0141 2345678" />}
            </FormField>
            <FormField label="Email" error={errors.email?.message}>
              {(p) => <Input {...p} {...register("email")} type="email" autoComplete="off" />}
            </FormField>
          </div>
          <FormField label="Website" error={errors.website?.message}>
            {(p) => <Input {...p} {...register("website")} inputMode="url" autoCapitalize="none" autoComplete="off" placeholder="www.shreeganeshmotors.in" />}
          </FormField>

          <fieldset className="flex flex-col gap-4">
            <legend className="mb-1 text-sm font-medium text-foreground">Primary Branch Address</legend>
            <FormField label="Address" required error={errors.addressLine1?.message}>
              {(p) => <Input {...p} {...register("addressLine1")} placeholder="Plot 14, Tonk Road" />}
            </FormField>
            <Input aria-label="Address line 2" {...register("addressLine2")} placeholder="Area, landmark" />
            <div className="grid gap-4 sm:grid-cols-3">
              <FormField label="State" required error={errors.stateId?.message}>
                {(p) => (
                  <Controller
                    control={control}
                    name="stateId"
                    render={({ field }) => (
                      <ComboboxInput
                        {...p}
                        value={field.value}
                        onBlur={field.onBlur}
                        onChange={(val) => {
                          field.onChange(val);
                          setValue("cityId", "", { shouldDirty: true });
                        }}
                        options={stateOptions}
                        placeholder="Search states"
                      />
                    )}
                  />
                )}
              </FormField>
              <FormField label="City" error={errors.cityId?.message}>
                {(p) => (
                  <Controller
                    control={control}
                    name="cityId"
                    render={({ field }) => (
                      <ComboboxInput
                        {...p}
                        value={field.value ?? ""}
                        onBlur={field.onBlur}
                        onChange={field.onChange}
                        options={cityOptions}
                        disabled={!stateId}
                        placeholder={stateId ? "Search cities" : "Choose a state first"}
                      />
                    )}
                  />
                )}
              </FormField>
              <FormField label="PIN Code" error={errors.pincode?.message}>
                {(p) => <Input {...p} {...register("pincode")} inputMode="numeric" maxLength={6} className="tabular-nums" />}
              </FormField>
            </div>
          </fieldset>
        </form>
        <SheetFooter className="flex-row justify-end gap-2 border-t border-border">
          <Button type="button" variant="ghost" onClick={() => close(false)}>
            Cancel
          </Button>
          <Button type="submit" form="garage-details-form" disabled={pending}>
            {pending ? "Saving…" : "Save Changes"}
          </Button>
        </SheetFooter>
        {unsaved.dialog}
      </SheetContent>
    </Sheet>
  );
}
