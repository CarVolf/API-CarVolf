"use client";

import { useMemo, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Controller, useFieldArray, useForm, useWatch, type FieldErrors } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/forms/form-field";
import { useUnsavedChanges } from "@/components/forms/use-unsaved-changes";
import { ComboboxInput, SelectInput } from "@/components/forms/fields";
import { formatRateBp, TAX_RATE_OPTIONS } from "@/features/settings/settings-schemas";
import { formatDuration, formatINR } from "@/lib/format";
import { formatQty, toMilli } from "@/lib/quantity";
import { saveEstimate } from "./actions";
import {
  CHARGE_KIND_LABELS,
  CHARGE_KINDS,
  estimateSchema,
  lineGross,
  paiseToInput,
  parseDiscount,
  priceEstimate,
  resolveDiscount,
  type EstimateInput,
  type EstimateLineDraft,
} from "./schemas";
import type { EstimateFormOptions } from "./queries";

// Line rows go single-line only at 2xl: beside the summary column, xl leaves ~590px, too narrow for the pickers.
const SERVICE_COLS = "2xl:grid-cols-[minmax(0,1fr)_88px_120px_96px_112px_32px]";
const PART_COLS = "2xl:grid-cols-[minmax(0,1fr)_96px_120px_96px_112px_32px]";
const CHARGE_COLS = "2xl:grid-cols-[128px_minmax(0,1fr)_120px_96px_112px_32px]";

/** Forgiving parse for the live summary only; the server validates properly. */
function money(v: string | undefined): number {
  const raw = (v ?? "").replace(/[₹,\s]/g, "");
  return /^\d+(\.\d{1,2})?$/.test(raw) ? Math.round(Number(raw) * 100) : 0;
}
function qty(v: string | undefined): string {
  const t = v?.trim() ?? "";
  return /^\d+(\.\d{1,3})?$/.test(t) ? t : "0";
}

function previewLines(v: Partial<EstimateInput>): EstimateLineDraft[] {
  const base = { garageServiceId: null, partId: null, minutes: null };
  return [
    ...(v.services ?? []).map((s) => ({ ...base, kind: "service" as const, description: s?.description ?? "", quantity: "1", unitPrice: money(s?.unitPrice), taxRate: Number(s?.taxRate) || 0 })),
    ...(v.parts ?? []).map((p) => ({ ...base, kind: "part" as const, description: p?.description ?? "", quantity: qty(p?.quantity), unitPrice: money(p?.unitPrice), taxRate: Number(p?.taxRate) || 0 })),
    ...(v.charges ?? []).map((c) => ({ ...base, kind: c?.kind ?? "other", description: c?.description ?? "", quantity: "1", unitPrice: money(c?.unitPrice), taxRate: Number(c?.taxRate) || 0 })),
  ];
}

function rateOptions(current: string | undefined) {
  const rates: number[] = [...TAX_RATE_OPTIONS];
  const n = Number(current);
  if (current && /^\d+$/.test(current) && !rates.includes(n)) rates.push(n);
  return rates.sort((a, b) => a - b).map((bp) => ({ value: String(bp), label: formatRateBp(bp) }));
}

function Err({ message }: { message?: string }) {
  return message ? <p className="txt-compact-small text-ui-fg-error">{message}</p> : null;
}

function CellLabel({ children }: { children: React.ReactNode }) {
  return (
    <span aria-hidden className="txt-compact-small-plus text-ui-fg-subtle 2xl:hidden">
      {children}
    </span>
  );
}

function ColumnHeads({ cols, labels }: { cols: string; labels: string[] }) {
  return (
    <div aria-hidden className={`hidden gap-3 px-4 pb-2 txt-compact-small-plus text-ui-fg-subtle 2xl:grid ${cols}`}>
      {labels.map((l, i) => (
        <span key={i} className={l === "Amount" ? "text-right" : undefined}>
          {l}
        </span>
      ))}
    </div>
  );
}

function arrayMessage(e: FieldErrors<EstimateInput>[keyof EstimateInput] | undefined): string | undefined {
  const x = e as { message?: unknown; root?: { message?: unknown } } | undefined;
  if (typeof x?.message === "string") return x.message;
  if (typeof x?.root?.message === "string") return x.root.message;
  return undefined;
}

export function EstimateForm({
  jobId,
  estimateId,
  defaults,
  options,
  interState,
  canSend,
  validityDays,
  cancelHref,
}: {
  jobId: string;
  /** Editing an existing estimate when set (a draft in place, otherwise a new version). */
  estimateId?: string;
  defaults: EstimateInput;
  options: EstimateFormOptions;
  interState: boolean;
  canSend: boolean;
  validityDays: number;
  cancelHref: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const form = useForm<EstimateInput>({
    resolver: zodResolver(estimateSchema, undefined, { raw: true }) as never,
    defaultValues: defaults,
  });
  const { register, handleSubmit, setError, control, formState, setValue } = form;
  const errors = formState.errors;
  const unsaved = useUnsavedChanges(formState.isDirty && !pending);
  const services = useFieldArray({ control, name: "services" });
  const parts = useFieldArray({ control, name: "parts" });
  const charges = useFieldArray({ control, name: "charges" });
  const values = useWatch({ control }) as Partial<EstimateInput>;
  const withGst = values.withGst ?? true;

  const svcById = useMemo(() => new Map(options.services.map((s) => [s.id, s])), [options.services]);
  const partById = useMemo(() => new Map(options.parts.map((p) => [p.id, p])), [options.parts]);
  const chosenSvc = new Set((values.services ?? []).map((s) => s?.garageServiceId).filter(Boolean));
  const chosenParts = new Set((values.parts ?? []).map((p) => p?.partId).filter(Boolean));
  const serviceOptions = useMemo(
    () =>
      options.services
        .filter((s) => s.isActive || defaults.services.some((d) => d.garageServiceId === s.id))
        .map((s) => ({ value: s.id, label: s.category ? `${s.name} · ${s.category}` : s.name })),
    [options.services, defaults.services],
  );
  const partOptions = useMemo(
    () =>
      options.parts
        .filter((p) => p.isActive || defaults.parts.some((d) => d.partId === p.id))
        .map((p) => ({ value: p.id, label: `${p.partNumber} · ${p.name} — ${formatQty(toMilli(p.available) > 0 ? p.available : "0", p.unit)} available` })),
    [options.parts, defaults.parts],
  );

  const lines = previewLines(values);
  const subtotal = lines.reduce((s, l) => s + lineGross(l), 0);
  const discountOk = parseDiscount(values.discountMode ?? "amount", values.discountValue) !== null;
  const discount = resolveDiscount(subtotal, values.discountMode ?? "amount", values.discountValue);
  const summary = priceEstimate(lines, { discount, withGst, interState });
  const t = summary.totals;

  function submit(v: EstimateInput, intent: "draft" | "send") {
    startTransition(async () => {
      const result = await saveEstimate(estimateId ? { estimateId } : { jobId }, { ...v, intent });
      if (!result.ok) {
        for (const [field, messages] of Object.entries(result.fieldErrors ?? {})) setError(field as never, { message: messages[0] });
        toast.error(result.message);
        return;
      }
      toast.success(result.message);
      unsaved.markSaved();
      router.push(`/estimates/${result.data.id}`);
    });
  }

  const row = (label: string, paise: number, opts?: { strong?: boolean; negative?: boolean }) => (
    <div className={opts?.strong ? "flex justify-between hairline-t border-ui-border-base pt-2 txt-compact-medium-plus" : "flex justify-between"}>
      <dt className={opts?.strong ? undefined : "text-ui-fg-subtle"}>{label}</dt>
      <dd className="txt-numeric">{formatINR((opts?.negative ? -paise : paise) / 100)}</dd>
    </div>
  );

  return (
    <>
      <form method="post" onSubmit={handleSubmit((v) => submit(v, "draft"))} className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]" noValidate>
        <div className="flex min-w-0 flex-col gap-4">
          {/* ---------- Services ---------- */}
          <Card className="gap-0">
            <CardHeader className="pb-3">
              <CardTitle>Services</CardTitle>
            </CardHeader>
            {services.fields.length > 0 && <ColumnHeads cols={SERVICE_COLS} labels={["Service", "Time (min)", "Price (₹)", "GST", "Amount", ""]} />}
            <ul className="flex flex-col">
              {services.fields.map((f, i) => {
                const e = errors.services?.[i];
                const l = values.services?.[i];
                const custom = l?.custom ?? f.custom;
                return (
                  <li key={f.id} className={`grid grid-cols-2 gap-3 hairline-t border-ui-border-base px-4 py-3 2xl:items-start ${SERVICE_COLS}`}>
                    <div className="col-span-2 flex flex-col gap-1 2xl:col-span-1">
                      <CellLabel>{custom ? "Custom Service" : "Service"}</CellLabel>
                      {custom ? (
                        <Input aria-label={`Service name, line ${i + 1}`} aria-invalid={e?.description ? true : undefined} {...register(`services.${i}.description`)} placeholder="e.g. Underbody coating" />
                      ) : (
                        <Controller
                          control={control}
                          name={`services.${i}.garageServiceId`}
                          render={({ field }) => (
                            <ComboboxInput
                              aria-label={`Service, line ${i + 1}`}
                              aria-invalid={e?.garageServiceId ? true : undefined}
                              value={field.value}
                              onBlur={field.onBlur}
                              onChange={(v) => {
                                field.onChange(v);
                                const s = svcById.get(v);
                                if (!s) return;
                                setValue(`services.${i}.description`, s.name);
                                setValue(`services.${i}.unitPrice`, paiseToInput(s.unitPrice));
                                setValue(`services.${i}.minutes`, String(s.minutes));
                                setValue(`services.${i}.taxRate`, String(s.taxRate));
                              }}
                              options={serviceOptions.map((o) => ({ ...o, disabled: o.value !== field.value && chosenSvc.has(o.value) }))}
                              placeholder="Search the service catalogue"
                              emptyText="No service by that name. Add a custom service instead."
                            />
                          )}
                        />
                      )}
                      <Err message={e?.garageServiceId?.message ?? e?.description?.message} />
                      {!custom && l?.minutes && /^\d+$/.test(l.minutes) && (
                        <p className="txt-compact-xsmall text-ui-fg-muted 2xl:hidden">About {formatDuration(Number(l.minutes))}</p>
                      )}
                    </div>
                    <div className="flex flex-col gap-1">
                      <CellLabel>Time (min)</CellLabel>
                      <Input aria-label={`Time in minutes, line ${i + 1}`} aria-invalid={e?.minutes ? true : undefined} {...register(`services.${i}.minutes`)} inputMode="numeric" className="txt-numeric" placeholder="—" />
                      <Err message={e?.minutes?.message} />
                    </div>
                    <div className="flex flex-col gap-1">
                      <CellLabel>Price (₹)</CellLabel>
                      <Input aria-label={`Price in rupees, line ${i + 1}`} aria-invalid={e?.unitPrice ? true : undefined} {...register(`services.${i}.unitPrice`)} inputMode="decimal" className="txt-numeric" placeholder="0" />
                      <Err message={e?.unitPrice?.message} />
                    </div>
                    <div className="flex flex-col gap-1">
                      <CellLabel>GST</CellLabel>
                      <Controller
                        control={control}
                        name={`services.${i}.taxRate`}
                        render={({ field }) => (
                          <SelectInput aria-label={`GST rate, line ${i + 1}`} value={field.value} onChange={field.onChange} onBlur={field.onBlur} options={rateOptions(field.value)} disabled={!withGst} />
                        )}
                      />
                      <Err message={e?.taxRate?.message} />
                    </div>
                    <p className="flex h-10 items-center self-end txt-compact-medium txt-numeric 2xl:justify-end 2xl:self-auto">{formatINR(money(l?.unitPrice) / 100)}</p>
                    <Button type="button" variant="transparent" size="icon-small" className="mt-1 justify-self-end" aria-label={`Remove service line ${i + 1}`} onClick={() => services.remove(i)}>
                      <Trash2 />
                    </Button>
                  </li>
                );
              })}
            </ul>
            <div className="flex flex-wrap items-center gap-2 hairline-t border-ui-border-base px-4 pt-3">
              {serviceOptions.length > 0 && (
                <Button type="button" variant="secondary" size="small" onClick={() => services.append({ custom: false, garageServiceId: "", description: "", minutes: "", unitPrice: "", taxRate: "1800" })}>
                  <Plus />
                  Add Service
                </Button>
              )}
              <Button type="button" variant="transparent" size="small" onClick={() => services.append({ custom: true, garageServiceId: "", description: "", minutes: "", unitPrice: "", taxRate: "1800" })}>
                <Plus />
                Add Custom Service
              </Button>
              <Err message={arrayMessage(errors.services)} />
            </div>
          </Card>

          {/* ---------- Parts ---------- */}
          <Card className="gap-0">
            <CardHeader className="pb-3">
              <CardTitle>Parts</CardTitle>
            </CardHeader>
            {parts.fields.length > 0 && <ColumnHeads cols={PART_COLS} labels={["Part", "Quantity", "Unit Price (₹)", "GST", "Amount", ""]} />}
            <ul className="flex flex-col">
              {parts.fields.map((f, i) => {
                const e = errors.parts?.[i];
                const l = values.parts?.[i];
                const p = l?.partId ? partById.get(l.partId) : undefined;
                const want = toMilli(qty(l?.quantity));
                const have = p ? Math.max(toMilli(p.available), 0) : 0;
                return (
                  <li key={f.id} className={`grid grid-cols-2 gap-3 hairline-t border-ui-border-base px-4 py-3 2xl:items-start ${PART_COLS}`}>
                    <div className="col-span-2 flex flex-col gap-1 2xl:col-span-1">
                      <CellLabel>Part</CellLabel>
                      <Controller
                        control={control}
                        name={`parts.${i}.partId`}
                        render={({ field }) => (
                          <ComboboxInput
                            aria-label={`Part, line ${i + 1}`}
                            aria-invalid={e?.partId ? true : undefined}
                            value={field.value}
                            onBlur={field.onBlur}
                            onChange={(v) => {
                              field.onChange(v);
                              const chosen = partById.get(v);
                              if (!chosen) return;
                              setValue(`parts.${i}.description`, chosen.name);
                              setValue(`parts.${i}.unitPrice`, paiseToInput(chosen.sellingPrice));
                              setValue(`parts.${i}.taxRate`, String(chosen.taxRate));
                            }}
                            options={partOptions.map((o) => ({ ...o, disabled: o.value !== field.value && chosenParts.has(o.value) }))}
                            placeholder="Search part no. or name"
                            emptyText="No part matches. Add it in the Parts Catalogue first."
                          />
                        )}
                      />
                      <Err message={e?.partId?.message} />
                      {p && want > 0 && (
                        have >= want ? (
                          <p className="txt-compact-xsmall text-ui-fg-muted">{formatQty(p.available, p.unit)} available</p>
                        ) : have === 0 ? (
                          <p className="txt-compact-xsmall text-ui-tag-orange-text">Out of stock, will be ordered</p>
                        ) : (
                          <p className="txt-compact-xsmall text-ui-tag-orange-text">Only {formatQty(p.available, p.unit)} available; the rest will be ordered</p>
                        )
                      )}
                    </div>
                    <div className="flex flex-col gap-1">
                      <CellLabel>Quantity</CellLabel>
                      <Input aria-label={`Quantity, line ${i + 1}`} aria-invalid={e?.quantity ? true : undefined} {...register(`parts.${i}.quantity`)} inputMode="decimal" className="txt-numeric" placeholder={p?.unit ?? "Qty"} />
                      <Err message={e?.quantity?.message} />
                    </div>
                    <div className="flex flex-col gap-1">
                      <CellLabel>Unit Price (₹)</CellLabel>
                      <Input aria-label={`Unit price in rupees, line ${i + 1}`} aria-invalid={e?.unitPrice ? true : undefined} {...register(`parts.${i}.unitPrice`)} inputMode="decimal" className="txt-numeric" placeholder="0" />
                      <Err message={e?.unitPrice?.message} />
                    </div>
                    <div className="flex flex-col gap-1">
                      <CellLabel>GST</CellLabel>
                      <Controller
                        control={control}
                        name={`parts.${i}.taxRate`}
                        render={({ field }) => (
                          <SelectInput aria-label={`GST rate, line ${i + 1}`} value={field.value} onChange={field.onChange} onBlur={field.onBlur} options={rateOptions(field.value)} disabled={!withGst} />
                        )}
                      />
                      <Err message={e?.taxRate?.message} />
                    </div>
                    <p className="flex h-10 items-center self-end txt-compact-medium txt-numeric 2xl:justify-end 2xl:self-auto">
                      {formatINR(lineGross({ quantity: qty(l?.quantity), unitPrice: money(l?.unitPrice) }) / 100)}
                    </p>
                    <Button type="button" variant="transparent" size="icon-small" className="mt-1 justify-self-end" aria-label={`Remove part line ${i + 1}`} onClick={() => parts.remove(i)}>
                      <Trash2 />
                    </Button>
                  </li>
                );
              })}
            </ul>
            <div className="flex flex-wrap items-center gap-2 hairline-t border-ui-border-base px-4 pt-3">
              <Button type="button" variant="secondary" size="small" onClick={() => parts.append({ partId: "", description: "", quantity: "1", unitPrice: "", taxRate: "1800" })}>
                <Plus />
                Add Part
              </Button>
              <p className="txt-compact-xsmall text-ui-fg-muted">Parts come from inventory so the job sheet can reserve them.</p>
            </div>
          </Card>

          {/* ---------- Labour and other charges ---------- */}
          <Card className="gap-0">
            <CardHeader className="pb-3">
              <CardTitle>Labour and Other Charges</CardTitle>
            </CardHeader>
            {charges.fields.length > 0 && <ColumnHeads cols={CHARGE_COLS} labels={["Type", "Description", "Amount (₹)", "GST", "Amount", ""]} />}
            <ul className="flex flex-col">
              {charges.fields.map((f, i) => {
                const e = errors.charges?.[i];
                const l = values.charges?.[i];
                return (
                  <li key={f.id} className={`grid grid-cols-2 gap-3 hairline-t border-ui-border-base px-4 py-3 2xl:items-start ${CHARGE_COLS}`}>
                    <div className="flex flex-col gap-1">
                      <CellLabel>Type</CellLabel>
                      <Controller
                        control={control}
                        name={`charges.${i}.kind`}
                        render={({ field }) => (
                          <SelectInput
                            aria-label={`Charge type, line ${i + 1}`}
                            value={field.value}
                            onChange={field.onChange}
                            onBlur={field.onBlur}
                            options={CHARGE_KINDS.map((k) => ({ value: k, label: CHARGE_KIND_LABELS[k] }))}
                          />
                        )}
                      />
                    </div>
                    <div className="col-span-2 row-start-2 flex flex-col gap-1 2xl:col-span-1 2xl:row-start-auto">
                      <CellLabel>Description</CellLabel>
                      <Input aria-label={`Charge description, line ${i + 1}`} aria-invalid={e?.description ? true : undefined} {...register(`charges.${i}.description`)} placeholder="e.g. Diagnosis, Towing" />
                      <Err message={e?.description?.message} />
                    </div>
                    <div className="flex flex-col gap-1">
                      <CellLabel>Amount (₹)</CellLabel>
                      <Input aria-label={`Amount in rupees, line ${i + 1}`} aria-invalid={e?.unitPrice ? true : undefined} {...register(`charges.${i}.unitPrice`)} inputMode="decimal" className="txt-numeric" placeholder="0" />
                      <Err message={e?.unitPrice?.message} />
                    </div>
                    <div className="flex flex-col gap-1">
                      <CellLabel>GST</CellLabel>
                      <Controller
                        control={control}
                        name={`charges.${i}.taxRate`}
                        render={({ field }) => (
                          <SelectInput aria-label={`GST rate, line ${i + 1}`} value={field.value} onChange={field.onChange} onBlur={field.onBlur} options={rateOptions(field.value)} disabled={!withGst} />
                        )}
                      />
                    </div>
                    <p className="flex h-10 items-center self-end txt-compact-medium txt-numeric 2xl:justify-end 2xl:self-auto">{formatINR(money(l?.unitPrice) / 100)}</p>
                    <Button type="button" variant="transparent" size="icon-small" className="mt-1 justify-self-end" aria-label={`Remove charge line ${i + 1}`} onClick={() => charges.remove(i)}>
                      <Trash2 />
                    </Button>
                  </li>
                );
              })}
            </ul>
            <div className="flex flex-wrap items-center gap-2 hairline-t border-ui-border-base px-4 pt-3">
              <Button type="button" variant="secondary" size="small" onClick={() => charges.append({ kind: "labour", description: "", unitPrice: "", taxRate: "1800" })}>
                <Plus />
                Add Charge
              </Button>
            </div>
          </Card>

          <Card>
            <CardContent>
              <FormField label="Notes" error={errors.notes?.message} help="Printed on the estimate.">
                {(p) => <Textarea {...p} {...register("notes")} rows={3} placeholder="Rear brake drums need checking at the next service." />}
              </FormField>
            </CardContent>
          </Card>
        </div>

        {/* ---------- Summary ---------- */}
        <div className="xl:sticky xl:top-4 xl:self-start">
          <Card>
            <CardHeader>
              <CardTitle>Summary</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor="with-gst">With GST</Label>
                <Controller
                  control={control}
                  name="withGst"
                  render={({ field }) => <Switch id="with-gst" checked={field.value} onCheckedChange={field.onChange} />}
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="discount-value">Discount</Label>
                <div className="grid grid-cols-[72px_minmax(0,1fr)] gap-2">
                  <Controller
                    control={control}
                    name="discountMode"
                    render={({ field }) => (
                      <SelectInput
                        aria-label="Discount type"
                        value={field.value}
                        onChange={field.onChange}
                        options={[
                          { value: "amount", label: "₹" },
                          { value: "percent", label: "%" },
                        ]}
                      />
                    )}
                  />
                  <Input id="discount-value" aria-invalid={errors.discountValue || !discountOk ? true : undefined} {...register("discountValue")} inputMode="decimal" className="txt-numeric" placeholder="0" />
                </div>
                <Err message={errors.discountValue?.message} />
              </div>

              <dl className="flex flex-col gap-2 hairline-t border-ui-border-base pt-4 txt-compact-small">
                {row("Labour", summary.buckets.labour)}
                {row("Parts", summary.buckets.parts)}
                {row("Other", summary.buckets.other)}
                {t.discount > 0 && row("Discount", t.discount, { negative: true })}
                {withGst && (interState ? row("IGST", t.igst) : (
                  <>
                    {row("CGST", t.cgst)}
                    {row("SGST", t.sgst)}
                  </>
                ))}
                {t.roundOff !== 0 && row("Round Off", t.roundOff)}
                {row("Grand Total", t.total, { strong: true })}
              </dl>
              {!withGst && <p className="txt-compact-xsmall text-ui-fg-muted">Without GST: every line is charged at 0%.</p>}
              <div className="flex flex-col gap-2">
                {canSend && (
                  <Button type="button" disabled={pending} onClick={handleSubmit((v) => submit(v, "send"))}>
                    Save &amp; Send
                  </Button>
                )}
                <Button type="submit" variant="secondary" disabled={pending}>
                  {pending ? "Saving…" : "Save as Draft"}
                </Button>
                <Button variant="transparent" nativeButton={false} render={<Link href={cancelHref} />}>
                  Cancel
                </Button>
              </div>
              {canSend && (
                <p className="txt-compact-xsmall text-ui-fg-muted">
                  Sending marks the estimate as sent and starts its {validityDays}-day validity. Messages to customers aren&apos;t available yet; print it or save it as a PDF.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </form>
      {unsaved.dialog}
    </>
  );
}
