"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { AlertTriangle } from "lucide-react";
import { Button } from "@bms-carvolf/ui/button";
import { Checkbox } from "@bms-carvolf/ui/checkbox";
import { Input } from "@bms-carvolf/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@bms-carvolf/ui/sheet";
import { Textarea } from "@bms-carvolf/ui/textarea";
import { FormField } from "@/components/forms/form-field";
import { useUnsavedChanges } from "@/components/forms/use-unsaved-changes";
import { ComboboxInput, FormDatePicker, FormSelect, SelectInput } from "@/components/forms/fields";
import type { LocationOptions } from "@bms-carvolf/core/features/master/locations";
import { createCustomer, updateCustomer } from "@bms-carvolf/core/features/customers/actions";
import {
  CHANNEL_LABELS,
  CHANNELS,
  CUSTOMER_TYPE_LABELS,
  CUSTOMER_TYPES,
  customerSchema,
  GENDER_LABELS,
  GENDERS,
  type CustomerInput,
} from "@bms-carvolf/core/features/customers/schemas";
import { NEW_TAB } from "@bms-carvolf/core/lib/new-tab";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  locations: LocationOptions;
  /** Edit mode when set. */
  customerId?: string;
  defaults?: Partial<CustomerInput>;
  /** After create: go to the new profile (default) or stay. */
  onCreated?: (customer: { id: string; code: string }) => void;
};

const TYPE_OPTIONS = CUSTOMER_TYPES.map((t) => ({ value: t, label: CUSTOMER_TYPE_LABELS[t] }));
const GENDER_OPTIONS = [{ value: "", label: "Not specified" }, ...GENDERS.map((g) => ({ value: g, label: GENDER_LABELS[g] }))];
const CHANNEL_OPTIONS = CHANNELS.map((c) => ({ value: c, label: CHANNEL_LABELS[c] }));

const EMPTY: CustomerInput = { name: "", phone: "", type: "individual", preferredChannel: "whatsapp", tags: "" };

export function CustomerForm({ open, onOpenChange, locations, customerId, defaults, onCreated }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [duplicates, setDuplicates] = useState<{ id: string; name: string; code: string }[] | null>(null);
  const [sameWhatsapp, setSameWhatsapp] = useState(!defaults?.whatsapp || defaults.whatsapp === defaults.phone);
  const form = useForm<CustomerInput>({
    // raw: submit the user's input; the server action parses (and transforms) it once.
    resolver: zodResolver(customerSchema, undefined, { raw: true }) as never,
    defaultValues: { ...EMPTY, ...defaults },
  });
  const { register, handleSubmit, setError, control, formState } = form;
  const errors = formState.errors;
  const unsaved = useUnsavedChanges(open && formState.isDirty && !pending);
  const close = unsaved.guardOpenChange(onOpenChange);
  const type = useWatch({ control, name: "type" });
  const stateId = useWatch({ control, name: "stateId" });
  const stateOptions = useMemo(() => locations.states.map((s) => ({ value: s.id, label: s.name })), [locations.states]);
  const cityOptions = useMemo(
    () => locations.cities.filter((c) => c.stateId === stateId).map((c) => ({ value: c.id, label: c.name })),
    [locations.cities, stateId],
  );

  function submit(values: CustomerInput, allowDuplicatePhone = false) {
    startTransition(async () => {
      const payload = { ...values, whatsapp: sameWhatsapp ? "" : values.whatsapp, allowDuplicatePhone };
      const result = customerId ? await updateCustomer(customerId, payload) : await createCustomer(payload);
      if (!result.ok) {
        for (const [field, messages] of Object.entries(result.fieldErrors ?? {})) {
          setError(field as keyof CustomerInput, { message: messages[0] });
        }
        toast.error(result.message);
        return;
      }
      if ("duplicates" in result.data) {
        setDuplicates(result.data.duplicates);
        return;
      }
      toast.success(result.message);
      onOpenChange(false);
      setDuplicates(null);
      if (!customerId && "code" in result.data) {
        const created = result.data as { id: string; code: string };
        if (onCreated) onCreated(created);
        else router.push(`/customers/${created.id}`);
      } else router.refresh();
    });
  }

  return (
    <Sheet open={open} onOpenChange={close}>
      <SheetContent className="w-full overflow-y-auto [--sheet-width:720px]">
        <SheetHeader>
          <SheetTitle>{customerId ? "Edit Customer" : "Add Customer"}</SheetTitle>
          <SheetDescription>Phone is used to find customers at check-in.</SheetDescription>
        </SheetHeader>
        <form id="customer-form" method="post" onSubmit={handleSubmit((v) => submit(v))} className="flex flex-col gap-5 px-6 pb-6" noValidate>
          <FormField label="Full Name" required error={errors.name?.message}>
            {(p) => <Input {...p} {...register("name")} autoComplete="off" />}
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Mobile" required error={errors.phone?.message} help="10 digits; +91 added automatically.">
              {(p) => <Input {...p} {...register("phone")} inputMode="tel" placeholder="98290 12345" />}
            </FormField>
            <FormField label="WhatsApp" error={errors.whatsapp?.message}>
              {(p) => (
                <div className="flex flex-col gap-1.5">
                  <Input {...p} {...register("whatsapp")} inputMode="tel" disabled={sameWhatsapp} placeholder={sameWhatsapp ? "Same as mobile" : ""} />
                  <label className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Checkbox aria-label="WhatsApp same as mobile" checked={sameWhatsapp} onCheckedChange={(v) => setSameWhatsapp(Boolean(v))} />
                    Same as mobile
                  </label>
                </div>
              )}
            </FormField>
          </div>

          {duplicates && (
            <div role="alert" className="flex flex-col gap-2 rounded-md border border-warning/30 bg-warning-subtle p-3 text-sm text-warning-text">
              <p className="flex items-center gap-2 text-sm font-medium">
                <AlertTriangle className="size-4" /> This mobile number is already used
              </p>
              <ul className="flex flex-col gap-1">
                {duplicates.map((d) => (
                  <li key={d.id}>
                    <Link href={`/customers/${d.id}`} {...NEW_TAB} className="underline underline-offset-2">
                      {d.name} · {d.code}
                    </Link>
                  </li>
                ))}
              </ul>
              <div className="flex gap-2">
                <Button type="button" size="sm" variant="outline" onClick={() => setDuplicates(null)}>
                  Change Number
                </Button>
                <Button type="button" size="sm" onClick={handleSubmit((v) => submit(v, true))} disabled={pending}>
                  {customerId ? "Save Anyway" : "Create Anyway"}
                </Button>
              </div>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Email" error={errors.email?.message}>
              {(p) => <Input {...p} {...register("email")} type="email" autoComplete="off" />}
            </FormField>
            <FormField label="Customer Type" required error={errors.type?.message}>
              {(p) => (
                <FormSelect {...p} control={control} name="type" options={TYPE_OPTIONS} />
              )}
            </FormField>
          </div>
          {type !== "individual" && (
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Company Name" required error={errors.companyName?.message}>
                {(p) => <Input {...p} {...register("companyName")} />}
              </FormField>
              <FormField label="GSTIN" error={errors.gstin?.message} help="Printed on tax invoices.">
                {(p) => <Input {...p} {...register("gstin")} className="font-mono uppercase" maxLength={15} />}
              </FormField>
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Date of Birth" error={errors.dateOfBirth?.message}>
              {(p) => <FormDatePicker {...p} control={control} name="dateOfBirth" fromYear={1930} />}
            </FormField>
            <FormField label="Gender" error={errors.gender?.message}>
              {(p) => (
                <Controller
                  control={control}
                  name="gender"
                  render={({ field }) => (
                    <SelectInput
                      {...p}
                      value={field.value ?? ""}
                      onChange={(v) => field.onChange(v || undefined)}
                      onBlur={field.onBlur}
                      options={GENDER_OPTIONS}
                      placeholder="Not specified"
                    />
                  )}
                />
              )}
            </FormField>
          </div>
          <FormField label="Address" error={errors.addressLine1?.message}>
            {(p) => <Input {...p} {...register("addressLine1")} placeholder="House, street" />}
          </FormField>
          <Input aria-label="Address line 2" {...register("addressLine2")} placeholder="Area, landmark" />
          <div className="grid gap-4 sm:grid-cols-3">
            <FormField label="State" error={errors.stateId?.message}>
              {(p) => (
                <Controller
                  control={control}
                  name="stateId"
                  render={({ field }) => (
                    <ComboboxInput
                      {...p}
                      value={field.value ?? ""}
                      onChange={(v) => {
                        if (v !== (field.value ?? "")) form.setValue("cityId", "");
                        field.onChange(v);
                      }}
                      onBlur={field.onBlur}
                      options={stateOptions}
                      placeholder="Select state"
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
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      options={cityOptions}
                      disabled={!stateId}
                      placeholder={stateId ? "Select city" : "Choose a state first"}
                    />
                  )}
                />
              )}
            </FormField>
            <FormField label="PIN Code" error={errors.pincode?.message}>
              {(p) => <Input {...p} {...register("pincode")} inputMode="numeric" maxLength={6} />}
            </FormField>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Preferred Channel" required error={errors.preferredChannel?.message}>
              {(p) => (
                <FormSelect {...p} control={control} name="preferredChannel" options={CHANNEL_OPTIONS} />
              )}
            </FormField>
            <FormField label="Tags" help="Comma separated, e.g. fleet, VIP" error={errors.tags?.message}>
              {(p) => <Input {...p} {...register("tags")} />}
            </FormField>
          </div>
          <FormField label="Notes" error={errors.notes?.message}>
            {(p) => <Textarea {...p} {...register("notes")} rows={3} />}
          </FormField>
        </form>
        <SheetFooter className="flex-row justify-end gap-2 border-t border-border">
          <Button type="button" variant="ghost" onClick={() => close(false)}>
            Cancel
          </Button>
          <Button type="submit" form="customer-form" disabled={pending}>
            {pending ? "Saving…" : customerId ? "Save Changes" : "Add Customer"}
          </Button>
        </SheetFooter>
        {unsaved.dialog}
      </SheetContent>
    </Sheet>
  );
}
