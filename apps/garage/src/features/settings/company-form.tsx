"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@bms-carvolf/ui/button";
import { Input } from "@bms-carvolf/ui/input";
import { FormField } from "@/components/forms/form-field";
import { useUnsavedChanges } from "@/components/forms/use-unsaved-changes";
import { updateCompany } from "@bms-carvolf/core/features/settings/actions";
import { PendingChangeNote } from "./pending-change";
import { companySchema, type CompanyInput } from "@bms-carvolf/core/features/settings/settings-schemas";

export function CompanyForm({
  defaults,
  pendingGstin,
  canEdit,
}: {
  defaults: CompanyInput;
  pendingGstin: { requested: string; since: Date } | null;
  canEdit: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const form = useForm<CompanyInput>({
    resolver: zodResolver(companySchema, undefined, { raw: true }) as never,
    defaultValues: defaults,
  });
  const { register, handleSubmit, setError, formState } = form;
  const unsaved = useUnsavedChanges(formState.isDirty && !pending);
  const errors = formState.errors;

  function submit(values: CompanyInput) {
    startTransition(async () => {
      const result = await updateCompany(values);
      if (!result.ok) {
        for (const [field, messages] of Object.entries(result.fieldErrors ?? {})) setError(field as keyof CompanyInput, { message: messages[0] });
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
        <FormField label="Legal Name" error={errors.legalName?.message} help="As registered for GST. Printed on tax invoices.">
          {(p) => <Input {...p} {...register("legalName")} />}
        </FormField>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="GSTIN" error={errors.gstin?.message} help={pendingGstin ? undefined : "Changes need CarVolf approval."}>
            {(p) => (
              <div className="flex flex-col gap-1.5">
                <Input {...p} {...register("gstin")} className="font-mono uppercase" maxLength={15} readOnly={Boolean(pendingGstin)} />
                {pendingGstin && <PendingChangeNote requested={pendingGstin.requested} since={pendingGstin.since} />}
              </div>
            )}
          </FormField>
          <FormField label="PAN" error={errors.pan?.message}>
            {(p) => <Input {...p} {...register("pan")} className="font-mono uppercase" maxLength={10} />}
          </FormField>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Phone" error={errors.phone?.message}>
            {(p) => <Input {...p} {...register("phone")} inputMode="tel" />}
          </FormField>
          <FormField label="Email" error={errors.email?.message}>
            {(p) => <Input {...p} {...register("email")} type="email" />}
          </FormField>
        </div>
        <FormField label="Website" error={errors.website?.message}>
          {(p) => <Input {...p} {...register("website")} placeholder="www.example.in" autoCapitalize="none" />}
        </FormField>
      </fieldset>
      {canEdit && (
        <div className="flex justify-end">
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : "Save Company Details"}
          </Button>
        </div>
      )}
      {unsaved.dialog}
    </form>
  );
}
