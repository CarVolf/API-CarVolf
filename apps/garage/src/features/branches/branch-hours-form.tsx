"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@bms-carvolf/ui/button";
import { useUnsavedChanges } from "@/components/forms/use-unsaved-changes";
import { BusinessHoursGrid } from "@/features/settings/business-hours-grid";
import type { BusinessHours } from "@bms-carvolf/core/features/settings/settings-schemas";
import { saveBranchHours } from "@bms-carvolf/core/features/branches/actions";
import { hoursFormSchema, type HoursInput } from "@bms-carvolf/core/features/branches/schemas";

export function BranchHoursForm({ branchId, hours, canEdit }: { branchId: string; hours: BusinessHours; canEdit: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const form = useForm<HoursInput>({
    resolver: zodResolver(hoursFormSchema, undefined, { raw: true }) as never,
    defaultValues: { hours },
  });
  const { control, handleSubmit, formState } = form;
  const unsaved = useUnsavedChanges(formState.isDirty && !pending);

  function submit(values: HoursInput) {
    startTransition(async () => {
      const result = await saveBranchHours(branchId, values);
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
    <form method="post" onSubmit={handleSubmit(submit)} className="flex max-w-[720px] flex-col gap-4" noValidate>
      <Controller
        control={control}
        name="hours"
        render={({ field }) => <BusinessHoursGrid value={field.value} onChange={field.onChange} errors={formState.errors.hours} disabled={!canEdit} />}
      />
      {canEdit && (
        <div className="flex justify-end">
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : "Save Hours"}
          </Button>
        </div>
      )}
      {unsaved.dialog}
    </form>
  );
}
