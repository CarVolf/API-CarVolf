"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/forms/form-field";
import { FormSelect } from "@/components/forms/fields";
import { GARAGE_TYPE_LABELS, GARAGE_TYPES } from "@/features/platform/garages/schemas";
import { useUnsavedChanges } from "@/components/forms/use-unsaved-changes";
import { BusinessHoursGrid } from "@/features/settings/business-hours-grid";
import { PendingChangeNote } from "@/features/settings/pending-change";
import { cn } from "@/lib/utils";
import { updateGarageProfile } from "./actions";
import { garageProfileSchema, PREFERENCES, SERVICES_OFFERED, SOCIAL_LINKS, type GarageProfileInput } from "./schemas";

const TYPE_OPTIONS = GARAGE_TYPES.map((t) => ({ value: t, label: GARAGE_TYPE_LABELS[t] }));

export function GarageProfileForm({
  defaults,
  pendingName,
  canEdit,
}: {
  defaults: GarageProfileInput;
  pendingName: { requested: string; since: Date } | null;
  canEdit: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const form = useForm<GarageProfileInput>({
    resolver: zodResolver(garageProfileSchema, undefined, { raw: true }) as never,
    defaultValues: defaults,
  });
  const { register, handleSubmit, setError, control, formState } = form;
  const unsaved = useUnsavedChanges(formState.isDirty && !pending);
  const errors = formState.errors;
  const description = useWatch({ control, name: "description" }) ?? "";

  function submit(values: GarageProfileInput) {
    startTransition(async () => {
      // The name is locked while a change waits for approval.
      const result = await updateGarageProfile(pendingName ? { ...values, name: defaults.name } : values);
      if (!result.ok) {
        for (const [field, messages] of Object.entries(result.fieldErrors ?? {})) setError(field as keyof GarageProfileInput, { message: messages[0] });
        toast.error(result.message);
        return;
      }
      toast.success(result.message);
      form.reset(values);
      router.refresh();
    });
  }

  return (
    <form method="post" onSubmit={handleSubmit(submit)} className="flex flex-col gap-4" noValidate>
      <fieldset disabled={!canEdit} className="contents">
        <Card>
          <CardHeader>
            <CardTitle>Basic Information</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <FormField label="Garage Name" required error={errors.name?.message} help={pendingName ? undefined : "Changes need CarVolf approval."}>
              {(p) => (
                <div className="flex flex-col gap-1.5">
                  <Input {...p} {...register("name")} readOnly={Boolean(pendingName)} />
                  {pendingName && <PendingChangeNote requested={pendingName.requested} since={pendingName.since} />}
                </div>
              )}
            </FormField>
            <FormField label="Tagline" error={errors.tagline?.message}>
              {(p) => <Input {...p} {...register("tagline")} placeholder="Multi-brand car service since 2012" />}
            </FormField>
            <FormField label="Description" error={errors.description?.message} help={`${description.length}/500 characters`}>
              {(p) => <Textarea {...p} {...register("description")} rows={4} maxLength={500} />}
            </FormField>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Phone" error={errors.phone?.message}>
                {(p) => <Input {...p} {...register("phone")} inputMode="tel" />}
              </FormField>
              <FormField label="Email" error={errors.email?.message}>
                {(p) => <Input {...p} {...register("email")} type="email" />}
              </FormField>
            </div>
            <div className="grid gap-4 sm:grid-cols-[1fr_1fr_160px]">
              <FormField label="Website" error={errors.website?.message}>
                {(p) => <Input {...p} {...register("website")} placeholder="www.example.in" />}
              </FormField>
              <FormField label="Business Type" required error={errors.businessType?.message}>
                {(p) => <FormSelect {...p} control={control} name="businessType" options={TYPE_OPTIONS} disabled={!canEdit} />}
              </FormField>
              <FormField label="Established" error={errors.establishedYear?.message}>
                {(p) => <Input {...p} {...register("establishedYear")} inputMode="numeric" maxLength={4} placeholder="2012" className="tabular-nums" />}
              </FormField>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Owner Details</CardTitle>
            <CardDescription>Who CarVolf contacts about the account. Not shown to customers.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <FormField label="Owner Name" error={errors.owner?.name?.message}>
              {(p) => <Input {...p} {...register("owner.name")} autoComplete="off" placeholder="Rajesh Patil" />}
            </FormField>
            <FormField label="Designation" error={errors.owner?.designation?.message}>
              {(p) => <Input {...p} {...register("owner.designation")} autoComplete="off" placeholder="Proprietor" />}
            </FormField>
            <FormField label="Owner Mobile" error={errors.owner?.phone?.message}>
              {(p) => <Input {...p} {...register("owner.phone")} inputMode="tel" autoComplete="off" placeholder="98765 43210" />}
            </FormField>
            <FormField label="Owner Email" error={errors.owner?.email?.message}>
              {(p) => <Input {...p} {...register("owner.email")} type="email" autoComplete="off" placeholder="rajesh.patil@gmail.com" />}
            </FormField>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Services Offered</CardTitle>
            <CardDescription>Shown on your public listing and booking page.</CardDescription>
          </CardHeader>
          <CardContent>
            <Controller
              control={control}
              name="services"
              render={({ field }) => (
                <div className="flex flex-wrap gap-2" role="group" aria-label="Services offered">
                  {SERVICES_OFFERED.map((s) => {
                    const on = field.value.includes(s);
                    return (
                      <button
                        key={s}
                        type="button"
                        aria-pressed={on}
                        disabled={!canEdit}
                        onClick={() => field.onChange(on ? field.value.filter((x) => x !== s) : SERVICES_OFFERED.filter((x) => x === s || field.value.includes(x)))}
                        className={cn(
                          "inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-sm transition-colors duration-[120ms] disabled:cursor-not-allowed disabled:opacity-60",
                          on
                            ? "border-ring bg-info-subtle text-primary"
                            : "border-border bg-card text-muted-foreground hover:bg-accent",
                        )}
                      >
                        {on && <Check className="size-3.5" aria-hidden />}
                        {s}
                      </button>
                    );
                  })}
                </div>
              )}
            />
            {errors.services?.message && <p className="mt-2 text-xs text-destructive">{errors.services.message}</p>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Business Hours</CardTitle>
          </CardHeader>
          <CardContent>
            <Controller
              control={control}
              name="hours"
              render={({ field }) => <BusinessHoursGrid value={field.value} onChange={field.onChange} errors={errors.hours} disabled={!canEdit} />}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Social & Links</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            {SOCIAL_LINKS.map(({ key, label, placeholder }) => (
              <FormField key={key} label={label} error={errors.social?.[key]?.message}>
                {(p) => <Input {...p} {...register(`social.${key}`)} placeholder={placeholder} />}
              </FormField>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Preferences</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col">
            {PREFERENCES.map(({ key, label, help }) => (
              <Controller
                key={key}
                control={control}
                name={`preferences.${key}`}
                render={({ field }) => (
                  <label className="flex items-center justify-between gap-4 py-2.5 border-b border-border last:border-0">
                    <span>
                      <span className="block text-sm font-medium text-foreground">{label}</span>
                      <span className="block text-xs text-muted-foreground">{help}</span>
                    </span>
                    <Switch checked={field.value} onCheckedChange={field.onChange} disabled={!canEdit} aria-label={label} />
                  </label>
                )}
              />
            ))}
          </CardContent>
        </Card>
      </fieldset>

      {canEdit && (
        <div className="flex justify-end">
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : "Save Profile"}
          </Button>
        </div>
      )}
      {unsaved.dialog}
    </form>
  );
}
