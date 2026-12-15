"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@bms-carvolf/ui/button";
import { Input } from "@bms-carvolf/ui/input";
import { FormField } from "@/components/forms/form-field";
import { setPasswordFromInvite } from "@bms-carvolf/core/features/staff/set-password-action";
import { setPasswordSchema, type SetPasswordInput } from "@bms-carvolf/core/features/staff/schemas";

export function SetPasswordForm({ uid, token }: { uid: string; token: string }) {
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<SetPasswordInput>({
    resolver: zodResolver(setPasswordSchema, undefined, { raw: true }) as never,
    defaultValues: { uid, token, password: "", confirm: "" },
  });
  const { register, handleSubmit, setError, formState } = form;
  const errors = formState.errors;

  function submit(values: SetPasswordInput) {
    setFormError(null);
    startTransition(async () => {
      // On success the action redirects to /login and never returns.
      const r = await setPasswordFromInvite(values);
      if (r && !r.ok) {
        for (const [field, messages] of Object.entries(r.fieldErrors ?? {})) setError(field as keyof SetPasswordInput, { message: messages[0] });
        if (!r.fieldErrors?.password && !r.fieldErrors?.confirm) setFormError(r.message);
      }
    });
  }

  return (
    <form method="post" onSubmit={handleSubmit(submit)} className="flex flex-col gap-4" noValidate>
      <FormField label="New Password" required error={errors.password?.message} help="At least 8 characters.">
        {(p) => <Input {...p} {...register("password")} type="password" autoComplete="new-password" />}
      </FormField>
      <FormField label="Confirm Password" required error={errors.confirm?.message}>
        {(p) => <Input {...p} {...register("confirm")} type="password" autoComplete="new-password" />}
      </FormField>
      {formError && (
        <p role="alert" className="text-sm text-destructive">
          {formError}
        </p>
      )}
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Saving…" : "Set Password"}
      </Button>
    </form>
  );
}
