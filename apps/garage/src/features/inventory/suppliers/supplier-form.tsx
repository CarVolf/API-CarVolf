"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@bms-carvolf/ui/button";
import { Input } from "@bms-carvolf/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@bms-carvolf/ui/sheet";
import { Switch } from "@bms-carvolf/ui/switch";
import { Textarea } from "@bms-carvolf/ui/textarea";
import { FormField } from "@/components/forms/form-field";
import { useUnsavedChanges } from "@/components/forms/use-unsaved-changes";
import { FormSelect } from "@/components/forms/fields";
import { createSupplier, updateSupplier } from "@bms-carvolf/core/features/inventory/suppliers/actions";
import { PAYMENT_TERM_OPTIONS, SUPPLIER_TYPES, supplierSchema, type SupplierInput } from "@bms-carvolf/core/features/inventory/suppliers/schemas";

const TYPE_OPTIONS = [{ value: "", label: "Not specified" }, ...SUPPLIER_TYPES.map((t) => ({ value: t, label: t }))];
const TERM_OPTIONS = [{ value: "", label: "Not set" }, ...PAYMENT_TERM_OPTIONS];

const EMPTY: SupplierInput = {
  name: "",
  type: "",
  gstin: "",
  pan: "",
  contactPerson: "",
  phone: "",
  email: "",
  address: "",
  paymentTermsDays: "30",
  creditLimit: "",
  bankHolder: "",
  bankName: "",
  bankAccountNumber: "",
  bankIfsc: "",
  isDefault: false,
  isActive: true,
};

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Edit mode when set. */
  supplierId?: string;
  defaults?: Partial<SupplierInput>;
  /** Inventory "settings" right: shows and saves bank details. */
  canEditBank: boolean;
};

export function SupplierForm({ open, onOpenChange, supplierId, defaults, canEditBank }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const form = useForm<SupplierInput>({
    resolver: zodResolver(supplierSchema, undefined, { raw: true }) as never,
    defaultValues: { ...EMPTY, ...defaults },
  });
  const { register, handleSubmit, setError, control, formState, reset } = form;
  const errors = formState.errors;
  const unsaved = useUnsavedChanges(open && formState.isDirty && !pending);
  const close = unsaved.guardOpenChange(onOpenChange);

  function submit(values: SupplierInput) {
    startTransition(async () => {
      const result = supplierId ? await updateSupplier(supplierId, values) : await createSupplier(values);
      if (!result.ok) {
        for (const [field, messages] of Object.entries(result.fieldErrors ?? {})) {
          setError(field as keyof SupplierInput, { message: messages[0] });
        }
        toast.error(result.message);
        return;
      }
      toast.success(result.message);
      // Bank details are sensitive: don't keep them in memory after saving.
      reset({ ...EMPTY });
      onOpenChange(false);
      if (supplierId) router.refresh();
      else router.push(`/inventory/suppliers/${result.data.id}`);
    });
  }

  return (
    <Sheet open={open} onOpenChange={close}>
      <SheetContent className="w-full overflow-y-auto [--sheet-width:720px]">
        <SheetHeader>
          <SheetTitle>{supplierId ? "Edit Supplier" : "Add Supplier"}</SheetTitle>
          <SheetDescription>Suppliers appear on purchase orders. GSTIN decides CGST/SGST or IGST.</SheetDescription>
        </SheetHeader>
        <form id="supplier-form" method="post" onSubmit={handleSubmit(submit)} className="flex flex-col gap-5 px-6 pb-6" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Supplier Name" required error={errors.name?.message}>
              {(p) => <Input {...p} {...register("name")} autoComplete="off" placeholder="Maharashtra Auto Parts" />}
            </FormField>
            <FormField label="Type" error={errors.type?.message}>
              {(p) => <FormSelect {...p} control={control} name="type" options={TYPE_OPTIONS} placeholder="Not specified" />}
            </FormField>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="GSTIN" error={errors.gstin?.message}>
              {(p) => <Input {...p} {...register("gstin")} className="font-mono uppercase" maxLength={15} autoComplete="off" />}
            </FormField>
            <FormField label="PAN" error={errors.pan?.message}>
              {(p) => <Input {...p} {...register("pan")} className="font-mono uppercase" maxLength={10} autoComplete="off" />}
            </FormField>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Contact Person" error={errors.contactPerson?.message}>
              {(p) => <Input {...p} {...register("contactPerson")} autoComplete="off" />}
            </FormField>
            <FormField label="Phone" required error={errors.phone?.message} help="Mobile, or landline with STD code.">
              {(p) => <Input {...p} {...register("phone")} inputMode="tel" placeholder="98765 43210" />}
            </FormField>
          </div>
          <FormField label="Email" error={errors.email?.message}>
            {(p) => <Input {...p} {...register("email")} type="email" autoComplete="off" />}
          </FormField>
          <FormField label="Address" error={errors.address?.message}>
            {(p) => <Textarea {...p} {...register("address")} rows={2} />}
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Payment Terms" error={errors.paymentTermsDays?.message}>
              {(p) => <FormSelect {...p} control={control} name="paymentTermsDays" options={TERM_OPTIONS} placeholder="Not set" />}
            </FormField>
            <FormField label="Credit Limit (₹)" error={errors.creditLimit?.message} help="Leave blank for no limit.">
              {(p) => <Input {...p} {...register("creditLimit")} inputMode="decimal" className="tabular-nums" />}
            </FormField>
          </div>

          {canEditBank && (
            <fieldset className="flex flex-col gap-4 rounded-md bg-background p-4">
              <legend className="sr-only">Bank Details</legend>
              <p className="text-sm font-medium text-foreground">Bank Details</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Account Holder" error={errors.bankHolder?.message}>
                  {(p) => <Input {...p} {...register("bankHolder")} autoComplete="off" />}
                </FormField>
                <FormField label="Bank" error={errors.bankName?.message}>
                  {(p) => <Input {...p} {...register("bankName")} autoComplete="off" />}
                </FormField>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Account Number" error={errors.bankAccountNumber?.message}>
                  {(p) => <Input {...p} {...register("bankAccountNumber")} inputMode="numeric" className="font-mono" autoComplete="off" />}
                </FormField>
                <FormField label="IFSC" error={errors.bankIfsc?.message}>
                  {(p) => <Input {...p} {...register("bankIfsc")} className="font-mono uppercase" maxLength={11} autoComplete="off" />}
                </FormField>
              </div>
            </fieldset>
          )}

          <div className="flex flex-col">
            {(
              [
                ["isDefault", "Default Supplier", "Preselected on new purchase orders. Only one supplier can be the default."],
                ["isActive", "Active", "Inactive suppliers can't be chosen on new purchase orders."],
              ] as const
            ).map(([name, label, help]) => (
              <Controller
                key={name}
                control={control}
                name={name}
                render={({ field }) => (
                  <label className="flex items-center justify-between gap-4 py-2.5 border-b border-border last:border-0">
                    <span>
                      <span className="block text-sm font-medium text-foreground">{label}</span>
                      <span className="block text-xs text-muted-foreground">{help}</span>
                    </span>
                    <Switch checked={field.value} onCheckedChange={field.onChange} aria-label={label} />
                  </label>
                )}
              />
            ))}
          </div>
        </form>
        <SheetFooter className="flex-row justify-end gap-2 border-t border-border">
          <Button type="button" variant="ghost" onClick={() => close(false)}>
            Cancel
          </Button>
          <Button type="submit" form="supplier-form" disabled={pending}>
            {pending ? "Saving…" : supplierId ? "Save Changes" : "Add Supplier"}
          </Button>
        </SheetFooter>
        {unsaved.dialog}
      </SheetContent>
    </Sheet>
  );
}
