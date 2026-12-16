"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Pencil } from "lucide-react";
import { Presence } from "@bms-carvolf/ui/presence";
import { GarageImagesPanel } from "./garage-images-panel";
import { Button } from "@bms-carvolf/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@bms-carvolf/ui/sheet";
import { Input } from "@bms-carvolf/ui/input";
import { Switch } from "@bms-carvolf/ui/switch";
import { Textarea } from "@bms-carvolf/ui/textarea";
import { FormField } from "@/components/forms/form-field";
import { FormSelect } from "@/components/forms/fields";
import { GARAGE_TYPE_LABELS, GARAGE_TYPES } from "@bms-carvolf/core/features/platform/garages/schemas";
import { useUnsavedChanges } from "@/components/forms/use-unsaved-changes";
import { PendingChangeNote } from "@/features/settings/pending-change";
import { updateGarageProfile } from "@bms-carvolf/core/features/garage-profile/actions";
import { garageProfileSchema, PREFERENCES, SOCIAL_LINKS, socialPrefix, type GarageProfileInput } from "@bms-carvolf/core/features/garage-profile/schemas";

const TYPE_OPTIONS = GARAGE_TYPES.map((t) => ({ value: t, label: GARAGE_TYPE_LABELS[t] }));

/** Garage Profile → Edit Profile: every field in one sheet. */
export function GarageProfileForm({
  open,
  onOpenChange,
  defaults,
  pendingName,
  pendingGstin,
  canEdit,
  images,
}: {
  /** Icon upload on its own (it saves straight away), above the form. */
  images?: Images;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaults: GarageProfileInput;
  pendingName: { requested: string; since: Date } | null;
  pendingGstin: { requested: string; since: Date } | null;
  canEdit: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const form = useForm<GarageProfileInput>({
    resolver: zodResolver(garageProfileSchema, undefined, { raw: true }) as never,
    defaultValues: defaults,
  });
  const { register, handleSubmit, setError, control, formState } = form;
  const unsaved = useUnsavedChanges(open && formState.isDirty && !pending);
  const close = unsaved.guardOpenChange(onOpenChange);
  const errors = formState.errors;
  const description = useWatch({ control, name: "description" }) ?? "";

  function submit(values: GarageProfileInput) {
    startTransition(async () => {
      // The name and GSTIN are locked while a change waits for approval.
      const result = await updateGarageProfile({ ...values, ...(pendingName ? { name: defaults.name } : {}), ...(pendingGstin ? { gstin: defaults.gstin } : {}) });
      if (!result.ok) {
        for (const [field, messages] of Object.entries(result.fieldErrors ?? {})) setError(field as keyof GarageProfileInput, { message: messages[0] });
        toast.error(result.message);
        return;
      }
      toast.success(result.message);
      form.reset(values);
      onOpenChange(false);
      router.refresh();
    });
  }

  return (
    <Sheet open={open} onOpenChange={close}>
      <SheetContent className="w-full overflow-y-auto [--sheet-width:720px]">
        <SheetHeader>
          <SheetTitle>Edit Garage Profile</SheetTitle>
          <SheetDescription>How this garage appears to customers on CarVolf. Name and GSTIN changes go to CarVolf for approval.</SheetDescription>
        </SheetHeader>
        {images && (
          <section className="flex flex-col gap-3 px-6 pb-6">
            <GarageImagesPanel icon={images.icon} defaultIcon={images.defaultIcon} canEdit={canEdit} />
            <p className="text-xs text-muted-foreground">The icon saves as soon as you upload it.</p>
          </section>
        )}
        <form id="garage-profile-form" method="post" onSubmit={handleSubmit(submit)} className="flex flex-col gap-8 px-6 pb-6" noValidate>
          <fieldset disabled={!canEdit} className="contents">
            <section className="flex flex-col gap-4">
              <header>
                <h3 className="text-sm font-medium">Basic Information</h3>
              </header>
              <div className="flex flex-col gap-4">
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
                    {(p) => <Input {...p} {...register("website")} placeholder="www.example.in" autoCapitalize="none" />}
                  </FormField>
                  <FormField label="Business Type" required error={errors.businessType?.message}>
                    {(p) => <FormSelect {...p} control={control} name="businessType" options={TYPE_OPTIONS} disabled={!canEdit} />}
                  </FormField>
                  <FormField label="Established" error={errors.establishedYear?.message}>
                    {(p) => <Input {...p} {...register("establishedYear")} inputMode="numeric" maxLength={4} placeholder="2012" className="tabular-nums" />}
                  </FormField>
                </div>
              </div>
            </section>

            <section className="flex flex-col gap-4">
              <header>
                <h3 className="text-sm font-medium">Tax Details</h3>
                <p className="text-sm text-muted-foreground">Printed on tax invoices.</p>
              </header>
              <div className="flex flex-col gap-4">
                <FormField label="Legal Name" error={errors.legalName?.message} help="As registered for GST.">
                  {(p) => <Input {...p} {...register("legalName")} placeholder="Patil Auto Works Pvt Ltd" />}
                </FormField>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField label="GSTIN" error={errors.gstin?.message} help={pendingGstin ? undefined : "Changes need CarVolf approval."}>
                    {(p) => (
                      <div className="flex flex-col gap-1.5">
                        <Input {...p} {...register("gstin")} className="font-mono uppercase" maxLength={15} readOnly={Boolean(pendingGstin)} placeholder="27ABCDE1234F1Z5" />
                        {pendingGstin && <PendingChangeNote requested={pendingGstin.requested} since={pendingGstin.since} />}
                      </div>
                    )}
                  </FormField>
                  <FormField label="PAN" error={errors.pan?.message}>
                    {(p) => <Input {...p} {...register("pan")} className="font-mono uppercase" maxLength={10} placeholder="ABCDE1234F" />}
                  </FormField>
                </div>
              </div>
            </section>

            <section className="flex flex-col gap-4">
              <header>
                <h3 className="text-sm font-medium">Owner Details</h3>
                <p className="text-sm text-muted-foreground">Who CarVolf contacts about the account. Not shown to customers.</p>
              </header>
              <div className="grid gap-4 sm:grid-cols-2">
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
              </div>
            </section>

            <section className="flex flex-col gap-4">
              <header>
                <h3 className="text-sm font-medium">Social & Links</h3>
              </header>
              <div className="grid gap-4 sm:grid-cols-2">
                {SOCIAL_LINKS.map(({ key, label, base, placeholder }) => (
                  <FormField
                    key={key}
                    label={label}
                    error={errors.social?.[key]?.message}
                    help={base ? `A username becomes ${socialPrefix(base)}username.` : "Paste the share link from Google Maps."}
                  >
                    {(p) => <Input {...p} {...register(`social.${key}`)} placeholder={placeholder} autoComplete="off" autoCapitalize="none" spellCheck={false} />}
                  </FormField>
                ))}
              </div>
            </section>

            <section className="flex flex-col gap-4">
              <header>
                <h3 className="text-sm font-medium">Preferences</h3>
              </header>
              <div className="flex flex-col">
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
              </div>
            </section>
          </fieldset>

        </form>
        <SheetFooter className="flex-row justify-end gap-2 border-t border-border">
          <Button type="button" variant="ghost" onClick={() => close(false)}>
            Cancel
          </Button>
          {canEdit && (
            <Button type="submit" form="garage-profile-form" disabled={pending}>
              {pending ? "Saving…" : "Save Profile"}
            </Button>
          )}
        </SheetFooter>
        {unsaved.dialog}
      </SheetContent>
    </Sheet>
  );
}

/** Garage Profile header action: opens the edit sheet. */
type Images = { icon: string | null; defaultIcon: string | null };

type Pending = { requested: string; since: Date } | null;

export function EditGarageProfileButton({ images, ...props }: { defaults: GarageProfileInput; pendingName: Pending; pendingGstin: Pending; images: Images }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Pencil />
        Edit Profile
      </Button>
      <Presence open={open}>{(o) => <GarageProfileForm {...props} images={images} canEdit open={o} onOpenChange={setOpen} />}</Presence>
    </>
  );
}
