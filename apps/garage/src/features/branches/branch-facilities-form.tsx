"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm, type Control } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@bms-carvolf/ui/button";
import { Checkbox } from "@bms-carvolf/ui/checkbox";
import { useUnsavedChanges } from "@/components/forms/use-unsaved-changes";
import { saveBranchFacilities } from "@bms-carvolf/core/features/branches/actions";
import { facilitiesSchema, type FacilitiesInput } from "@bms-carvolf/core/features/branches/schemas";

/** `facilities`: Facility Master; `methods`: Console Settings → Payment Methods. Both managed by Super Admins. */
export function BranchFacilitiesForm({ branchId, defaults, facilities, methods, canEdit }: { branchId: string; defaults: FacilitiesInput; facilities: string[]; methods: string[]; canEdit: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const form = useForm<FacilitiesInput>({
    resolver: zodResolver(facilitiesSchema, undefined, { raw: true }) as never,
    defaultValues: defaults,
  });
  const { control, handleSubmit, formState } = form;
  const unsaved = useUnsavedChanges(formState.isDirty && !pending);

  function submit(values: FacilitiesInput) {
    startTransition(async () => {
      const result = await saveBranchFacilities(branchId, values);
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      toast.success(result.message);
      form.reset(values);
      router.refresh();
    });
  }

  return (
    <form method="post" onSubmit={handleSubmit(submit)} className="flex max-w-[720px] flex-col gap-6" noValidate>
      <CheckboxGroup control={control} name="facilities" legend="Facilities" itemLabel={(o) => `${o} facility`} options={facilities} disabled={!canEdit} error={formState.errors.facilities?.message} />
      <CheckboxGroup
        control={control}
        name="paymentMethods"
        legend="Accepted Payment Methods"
        options={methods}
        itemLabel={(o) => `Accept ${o}`}
        disabled={!canEdit}
        error={formState.errors.paymentMethods?.message}
      />
      {canEdit && (
        <div className="flex justify-end">
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : "Save Facilities"}
          </Button>
        </div>
      )}
      {unsaved.dialog}
    </form>
  );
}

function CheckboxGroup({
  control,
  name,
  legend,
  options,
  itemLabel,
  disabled,
  error,
}: {
  control: Control<FacilitiesInput>;
  name: keyof FacilitiesInput;
  legend: string;
  options: readonly string[];
  /** Accessible name for each checkbox (Base UI renders a button, so the wrapping label doesn't name it). */
  itemLabel: (option: string) => string;
  disabled: boolean;
  error?: string;
}) {
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-3 text-sm font-medium text-foreground">{legend}</legend>
      <Controller
        control={control}
        name={name}
        render={({ field }) => {
          const value = field.value as string[];
          return (
            <div className="grid gap-3 sm:grid-cols-2">
              {options.map((o) => (
                <label key={o} className="flex items-center gap-2 text-sm text-foreground">
                  <Checkbox
                    checked={value.includes(o)}
                    disabled={disabled}
                    aria-label={itemLabel(o)}
                    onCheckedChange={(checked) => field.onChange(checked ? options.filter((x) => x === o || value.includes(x)) : value.filter((x) => x !== o))}
                  />
                  {o}
                </label>
              ))}
            </div>
          );
        }}
      />
      {error && <p className="text-xs text-destructive">{error}</p>}
    </fieldset>
  );
}
