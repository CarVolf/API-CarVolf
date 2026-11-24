"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/forms/form-field";
import { useUnsavedChanges } from "@/components/forms/use-unsaved-changes";
import { changeMyPassword, signOutOtherDevices, updateMyProfile } from "./profile-actions";
import { passwordChangeSchema, profileSchema, type PasswordChangeInput, type ProfileInput } from "./schemas";

type Result = { ok: boolean; message?: string; fieldErrors?: Record<string, string[]> };

/** Name, mobile and recovery email; the sign-in email is shown read-only because it's the ID. */
export function PersonalDetailsForm({ defaults, email, emailHelp, mobileRequired }: { defaults: ProfileInput; email: string; emailHelp: string; mobileRequired: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const form = useForm<ProfileInput>({ resolver: zodResolver(profileSchema, undefined, { raw: true }) as never, defaultValues: defaults });
  const { register, handleSubmit, setError, formState, reset } = form;
  const errors = formState.errors;
  const unsaved = useUnsavedChanges(formState.isDirty && !pending);

  function submit(values: ProfileInput) {
    startTransition(async () => {
      const r: Result = await updateMyProfile(values);
      if (!r.ok) {
        for (const [k, m] of Object.entries(r.fieldErrors ?? {})) setError(k as keyof ProfileInput, { message: m[0] });
        toast.error(r.message ?? "Couldn't save. Try again.");
        return;
      }
      toast.success(r.message ?? "Saved.");
      reset(values);
      router.refresh();
    });
  }

  return (
    <form method="post" noValidate onSubmit={handleSubmit(submit)} className="flex flex-col gap-4">
      <FormField label="Full Name" required error={errors.name?.message}>
        {(p) => <Input {...p} {...register("name")} autoComplete="name" />}
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Mobile" required={mobileRequired} error={errors.phone?.message}>
          {(p) => <Input {...p} {...register("phone")} inputMode="tel" autoComplete="tel" placeholder="98765 43210" />}
        </FormField>
        <FormField label="Email" help={emailHelp}>
          {(p) => <Input {...p} value={email} readOnly disabled />}
        </FormField>
      </div>
      <FormField label="Recovery Email" help="A second email to confirm it's you if you lose access. Must differ from your sign-in email." error={errors.recoveryEmail?.message}>
        {(p) => <Input {...p} {...register("recoveryEmail")} type="email" inputMode="email" autoComplete="off" placeholder="name@gmail.com" />}
      </FormField>
      <div className="flex justify-end">
        <Button type="submit" disabled={pending || !formState.isDirty}>
          {pending ? "Saving…" : "Save Changes"}
        </Button>
      </div>
      {unsaved.dialog}
    </form>
  );
}

const EMPTY_PASSWORD: PasswordChangeInput = { current: "", password: "", confirm: "" };

/** Current password, then the new one twice. Clears itself after saving (it holds secrets). */
export function ChangePasswordForm() {
  const [pending, startTransition] = useTransition();
  const form = useForm<PasswordChangeInput>({ resolver: zodResolver(passwordChangeSchema, undefined, { raw: true }) as never, defaultValues: EMPTY_PASSWORD });
  const { register, handleSubmit, setError, formState, reset } = form;
  const errors = formState.errors;

  function submit(values: PasswordChangeInput) {
    startTransition(async () => {
      const r: Result = await changeMyPassword(values);
      if (!r.ok) {
        for (const [k, m] of Object.entries(r.fieldErrors ?? {})) setError(k as keyof PasswordChangeInput, { message: m[0] });
        if (!r.fieldErrors) toast.error(r.message ?? "Couldn't change the password. Try again.");
        return;
      }
      reset(EMPTY_PASSWORD);
      toast.success(r.message ?? "Password changed.");
    });
  }

  return (
    <form method="post" noValidate onSubmit={handleSubmit(submit)} className="flex flex-col gap-4">
      <FormField label="Current Password" required error={errors.current?.message}>
        {(p) => <Input {...p} {...register("current")} type="password" autoComplete="current-password" />}
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="New Password" required error={errors.password?.message} help="At least 8 characters.">
          {(p) => <Input {...p} {...register("password")} type="password" autoComplete="new-password" />}
        </FormField>
        <FormField label="Confirm New Password" required error={errors.confirm?.message}>
          {(p) => <Input {...p} {...register("confirm")} type="password" autoComplete="new-password" />}
        </FormField>
      </div>
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">Other devices are signed out; this one stays signed in.</p>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Change Password"}
        </Button>
      </div>
    </form>
  );
}

/** Ends every other session for this login. */
export function SignOutOthersButton({ count }: { count: number }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [left, setLeft] = useState(count);
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={pending || left === 0}
      onClick={() =>
        startTransition(async () => {
          const r: Result = await signOutOtherDevices();
          if (!r.ok) {
            toast.error(r.message ?? "Couldn't sign out other devices.");
            return;
          }
          setLeft(0);
          toast.success(r.message ?? "Signed out.");
          router.refresh();
        })
      }
    >
      <LogOut />
      {pending ? "Signing Out…" : "Sign Out Other Devices"}
    </Button>
  );
}
