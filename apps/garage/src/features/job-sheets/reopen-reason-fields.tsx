"use client";

import type { UseFormReturn } from "react-hook-form";
import { FormField } from "@/components/forms/form-field";
import { FormSelect } from "@/components/forms/fields";
import { Textarea } from "@bms-carvolf/ui/textarea";
import { REOPEN_REASONS } from "@bms-carvolf/core/config/checklists";
import type { ReopenInput } from "@bms-carvolf/core/features/job-sheets/schemas";

const REOPEN_OPTIONS = Object.entries(REOPEN_REASONS).map(([value, label]) => ({ value, label }));

/** Reopen reason: a list of common reasons; "Other" opens a box for the reason in their own words. */
export function ReopenReasonFields({ form }: { form: UseFormReturn<ReopenInput> }) {
  const errors = form.formState.errors;
  const other = form.watch("reason") === "other";
  return (
    <>
      <FormField label="Reason" required error={errors.reason?.message}>
        {(p) => <FormSelect control={form.control} name="reason" options={REOPEN_OPTIONS} placeholder="Choose a reason" {...p} />}
      </FormField>
      {other && (
        <FormField label="Other reason" required error={errors.note?.message}>
          {(p) => <Textarea {...p} {...form.register("note")} rows={3} autoFocus placeholder="Customer reports brake noise again" />}
        </FormField>
      )}
    </>
  );
}
