"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/forms/form-field";
import { useUnsavedChanges } from "@/components/forms/use-unsaved-changes";
import { saveDocumentSettings } from "./actions";
import { documentSettingsSchema, type DocumentSettings, type DocumentSettingsInput } from "./settings-schemas";

export function DocumentsForm({ defaults, canEdit }: { defaults: DocumentSettings; canEdit: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const form = useForm<DocumentSettingsInput>({
    resolver: zodResolver(documentSettingsSchema, undefined, { raw: true }) as never,
    defaultValues: defaults,
  });
  const { register, handleSubmit, setError, formState } = form;
  const unsaved = useUnsavedChanges(formState.isDirty && !pending);
  const errors = formState.errors;

  function submit(values: DocumentSettingsInput) {
    startTransition(async () => {
      const result = await saveDocumentSettings(values);
      if (!result.ok) {
        for (const [field, messages] of Object.entries(result.fieldErrors ?? {})) setError(field as keyof DocumentSettingsInput, { message: messages[0] });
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
      <fieldset disabled={!canEdit} className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Estimate Validity (Days)" required error={errors.estimateValidityDays?.message} help="Estimates expire after this many days.">
            {(p) => <Input {...p} {...register("estimateValidityDays")} type="number" inputMode="numeric" min={1} max={90} className="tabular-nums" />}
          </FormField>
          <FormField label="Gate Pass OTP Validity (Minutes)" required error={errors.gatePassOtpMinutes?.message}>
            {(p) => <Input {...p} {...register("gatePassOtpMinutes")} type="number" inputMode="numeric" min={5} max={240} className="tabular-nums" />}
          </FormField>
        </div>
        <FormField label="Invoice Terms" error={errors.invoiceTerms?.message} help="Printed at the bottom of every tax invoice.">
          {(p) => <Textarea {...p} {...register("invoiceTerms")} rows={4} placeholder="Goods once sold will not be taken back. Subject to Jaipur jurisdiction." />}
        </FormField>
        <FormField label="Estimate Terms" error={errors.estimateTerms?.message}>
          {(p) => <Textarea {...p} {...register("estimateTerms")} rows={4} placeholder="Prices may change if additional faults are found during repair." />}
        </FormField>
        <FormField label="Footer Line" error={errors.footerLine?.message} help="One line under the totals on estimates and invoices.">
          {(p) => <Input {...p} {...register("footerLine")} placeholder="Thank you for servicing with us." />}
        </FormField>
      </fieldset>
      {canEdit && (
        <div className="flex justify-end">
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : "Save Document Settings"}
          </Button>
        </div>
      )}
      {unsaved.dialog}
    </form>
  );
}
