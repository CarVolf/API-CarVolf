"use client";

import { useTransition } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Logo } from "@/components/brand/logo";
import { FormSelect } from "@/components/forms/fields";
import { FormField } from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { saveBranding } from "./actions";
import { brandingSchema, SEAL_VARIANT_LABELS, SEAL_VARIANTS, type BrandingInput, type SealVariant } from "./schemas";

const VARIANT_OPTIONS = SEAL_VARIANTS.map((v) => ({ value: v, label: SEAL_VARIANT_LABELS[v] }));

/** The seal as garages' documents will show it. Brand files are used as-is, never redrawn. */
export function SealPreview({ variant, text }: { variant: SealVariant; text: string }) {
  if (variant === "seal") return <Image src="/brand/powered-by.svg" alt={text} width={398} height={140} unoptimized className="h-auto w-32" />;
  if (variant === "wordmark")
    return (
      <div className="flex items-center gap-2">
        <span className="text-xs text-muted-foreground">Powered by</span>
        <Logo className="w-28" />
      </div>
    );
  return <span className="text-xs text-muted-foreground">{text}</span>;
}

export function BrandingForm({ defaults, canEdit }: { defaults: BrandingInput; canEdit: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const { register, handleSubmit, control, formState, setError, reset } = useForm<BrandingInput>({
    resolver: zodResolver(brandingSchema, undefined, { raw: true }) as never,
    defaultValues: defaults,
  });
  const e = formState.errors;
  const live = useWatch({ control }) as BrandingInput;
  const text = live.text?.trim() || "Powered by CarVolf";

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <Card>
        <CardHeader>
          <CardTitle>Powered by CarVolf Seal</CardTitle>
          <CardDescription>Shown under the garage&apos;s own logo and details. Garages can&apos;t turn it off.</CardDescription>
        </CardHeader>
        <CardContent>
          <form
            id="branding-form"
            method="post"
            noValidate
            className="flex max-w-xl flex-col gap-5"
            onSubmit={handleSubmit((v) =>
              startTransition(async () => {
                const r = await saveBranding(v);
                if (!r.ok) {
                  for (const [field, messages] of Object.entries(r.fieldErrors ?? {})) setError(field as keyof BrandingInput, { message: messages[0] });
                  toast.error(r.message);
                  return;
                }
                toast.success(r.message ?? "Saved.");
                reset(v);
                router.refresh();
              }),
            )}
          >
            <fieldset disabled={!canEdit} className="flex flex-col gap-5">
              <FormField label="Style" required error={e.variant?.message}>
                {(p) => <FormSelect {...p} control={control} name="variant" options={VARIANT_OPTIONS} disabled={!canEdit} />}
              </FormField>
              <FormField label="Seal Text" required error={e.text?.message} help="Printed for Text only; the artwork uses it as its description.">
                {(p) => <Input {...p} {...register("text")} maxLength={40} />}
              </FormField>
              <div className="flex flex-col gap-1">
                <span className="text-sm font-medium text-foreground">Show On</span>
                <Controller
                  control={control}
                  name="showOnDocuments"
                  render={({ field }) => (
                    <label className="flex min-h-10 items-center gap-2 text-sm">
                      <Checkbox checked={Boolean(field.value)} disabled={!canEdit} onCheckedChange={(v) => field.onChange(Boolean(v))} />
                      Invoices, estimates, job sheets and receipts
                    </label>
                  )}
                />
                <Controller
                  control={control}
                  name="showOnPublicPages"
                  render={({ field }) => (
                    <label className="flex min-h-10 items-center gap-2 text-sm">
                      <Checkbox checked={Boolean(field.value)} disabled={!canEdit} onCheckedChange={(v) => field.onChange(Boolean(v))} />
                      Public pages (vehicle QR page, shared invoice links)
                    </label>
                  )}
                />
              </div>
            </fieldset>
            <p className="rounded-md bg-background px-3 py-2 text-sm text-muted-foreground">
              Uploading a new seal file isn&apos;t available yet: CarVolf has no file storage. The seal uses the approved artwork in the brand folder.
            </p>
            {canEdit && (
              <div>
                <Button type="submit" disabled={pending || !formState.isDirty}>
                  {pending ? "Saving…" : "Save Branding"}
                </Button>
              </div>
            )}
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Preview</CardTitle>
          <CardDescription>Foot of an invoice, with sample garage details.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border border-border bg-card p-4">
            <div className="flex items-start justify-between gap-4 border-b border-border pb-3">
              <div>
                <p className="text-sm font-medium text-foreground">Shree Ganesh Auto Works</p>
                <p className="text-xs text-muted-foreground">12 Tonk Road, Jaipur · GSTIN 08ABCDE1234F1Z0</p>
              </div>
              <div className="text-right">
                <p className="text-xs text-muted-foreground">Grand Total</p>
                <p className="text-sm font-medium tabular-nums text-foreground">₹12,450.00</p>
              </div>
            </div>
            <div className="flex min-h-16 items-center justify-center pt-3">
              {live.showOnDocuments ? (
                <SealPreview variant={(live.variant ?? "seal") as SealVariant} text={text} />
              ) : (
                <span className="text-xs text-muted-foreground">Seal hidden on documents</span>
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
