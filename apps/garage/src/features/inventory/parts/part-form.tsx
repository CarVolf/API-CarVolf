"use client";

import { useMemo, useRef, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/forms/form-field";
import { useUnsavedChanges } from "@/components/forms/use-unsaved-changes";
import { ComboboxInput, FormCombobox, FormSelect } from "@/components/forms/fields";
import { createPart, suggestPartNumberFor, updatePart } from "./actions";
import type { PartFormOptions } from "./queries";
import { CUSTOM_BRAND, PART_TYPE_LABELS, PART_TYPES, PART_UNITS, partSchema, TAX_RATES, type PartInput } from "./schemas";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  options: PartFormOptions;
  /** Edit mode when set. */
  partId?: string;
  defaults?: PartInput;
  branchName: string;
};

const TYPE_OPTIONS = PART_TYPES.map((t) => ({ value: t, label: PART_TYPE_LABELS[t] }));
const UNIT_OPTIONS = PART_UNITS.map((u) => ({ value: u, label: u }));
const TAX_OPTIONS = TAX_RATES.map((r) => ({ value: String(r), label: `${r / 100}%` }));

const EMPTY: PartInput = {
  name: "",
  partNumber: "",
  type: "part",
  categoryId: "",
  brandId: "",
  brandCustom: "",
  isUniversal: false,
  modelIds: [],
  unit: "nos",
  hsnCode: "",
  taxRate: "1800",
  purchasePrice: "",
  sellingPrice: "",
  mrp: "",
  reorderLevel: "",
  maxLevel: "",
  rack: "",
  shelf: "",
  openingStock: "",
  description: "",
};

function Rupees(props: React.ComponentProps<typeof Input>) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 txt-compact-medium text-ui-fg-muted" aria-hidden>
        ₹
      </span>
      <Input {...props} inputMode="decimal" className="pl-8 txt-numeric" autoComplete="off" />
    </div>
  );
}

export function PartForm({ open, onOpenChange, options, partId, defaults, branchName }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const lastSuggestion = useRef<string | null>(null);
  const form = useForm<PartInput>({
    resolver: zodResolver(partSchema, undefined, { raw: true }) as never,
    defaultValues: { ...EMPTY, ...defaults },
  });
  const { register, handleSubmit, setError, setValue, getValues, control, formState } = form;
  const errors = formState.errors;
  const unsaved = useUnsavedChanges(open && formState.isDirty && !pending);
  const close = unsaved.guardOpenChange(onOpenChange);
  const brandId = useWatch({ control, name: "brandId" });
  const isUniversal = useWatch({ control, name: "isUniversal" });
  const modelIds = useWatch({ control, name: "modelIds" });

  const categoryOptions = useMemo(() => options.categories.map((c) => ({ value: c.id, label: c.name })), [options.categories]);
  const brandOptions = useMemo(
    () => [...options.brands.map((b) => ({ value: b.id, label: b.name })), { value: CUSTOM_BRAND, label: "Other brand (type it in)" }],
    [options.brands],
  );
  const modelLabel = useMemo(() => new Map(options.models.map((m) => [m.id, m.label])), [options.models]);
  const modelOptions = useMemo(
    () => options.models.filter((m) => !modelIds.includes(m.id)).map((m) => ({ value: m.id, label: m.label })),
    [options.models, modelIds],
  );

  function onCategory(categoryId: string) {
    setValue("categoryId", categoryId, { shouldDirty: true });
    const cat = options.categories.find((c) => c.id === categoryId);
    if (!cat) return;
    if (cat.hsnCode) setValue("hsnCode", cat.hsnCode, { shouldDirty: true });
    if (cat.taxRate != null && (TAX_RATES as readonly number[]).includes(cat.taxRate)) setValue("taxRate", String(cat.taxRate), { shouldDirty: true });
    // Suggest a part number on create while the field is empty or still holds our last suggestion.
    const current = getValues("partNumber");
    if (!partId && (!current || current === lastSuggestion.current)) {
      void suggestPartNumberFor(cat.name).then((r) => {
        if (!r.ok) return;
        const now = getValues("partNumber");
        if (!now || now === lastSuggestion.current) {
          lastSuggestion.current = r.data.partNumber;
          setValue("partNumber", r.data.partNumber, { shouldDirty: true });
        }
      });
    }
  }

  function submit(values: PartInput) {
    startTransition(async () => {
      const result = partId ? await updatePart(partId, values) : await createPart(values);
      if (!result.ok) {
        for (const [field, messages] of Object.entries(result.fieldErrors ?? {})) {
          setError(field as keyof PartInput, { message: messages[0] });
        }
        toast.error(result.message);
        return;
      }
      toast.success(result.message);
      onOpenChange(false);
      if (!partId) router.push(`/inventory/parts/${result.data.id}`);
      else router.refresh();
    });
  }

  return (
    <Sheet open={open} onOpenChange={close}>
      <SheetContent className="w-full overflow-y-auto [--sheet-width:720px]">
        <SheetHeader>
          <SheetTitle>{partId ? "Edit Part" : "Add Part"}</SheetTitle>
          <SheetDescription>Rack, shelf{partId ? "" : " and opening stock"} apply to {branchName}.</SheetDescription>
        </SheetHeader>
        <form id="part-form" method="post" onSubmit={handleSubmit(submit)} className="flex flex-col gap-5 px-6 pb-6" noValidate>
          <FormField label="Part Name" required error={errors.name?.message}>
            {(p) => <Input {...p} {...register("name")} autoComplete="off" placeholder="Brake pads — front" />}
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Part No." required error={errors.partNumber?.message} help={partId ? undefined : "Suggested from the category; change it to the OEM number if you have one."}>
              {(p) => <Input {...p} {...register("partNumber")} className="font-mono uppercase" autoComplete="off" placeholder="BP-SW-1102" />}
            </FormField>
            <FormField label="Type" error={errors.type?.message}>
              {(p) => <FormSelect {...p} control={control} name="type" options={TYPE_OPTIONS} />}
            </FormField>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Category" error={errors.categoryId?.message}>
              {(p) => (
                <Controller
                  control={control}
                  name="categoryId"
                  render={({ field }) => (
                    <ComboboxInput
                      {...p}
                      value={field.value ?? ""}
                      onChange={onCategory}
                      onBlur={field.onBlur}
                      options={categoryOptions}
                      placeholder="Search categories"
                    />
                  )}
                />
              )}
            </FormField>
            <FormField label="Brand" error={errors.brandId?.message}>
              {(p) => <FormCombobox {...p} control={control} name="brandId" options={brandOptions} placeholder="Search brands" />}
            </FormField>
          </div>
          {brandId === CUSTOM_BRAND && (
            <FormField label="Brand Name" required error={errors.brandCustom?.message}>
              {(p) => <Input {...p} {...register("brandCustom")} autoComplete="off" />}
            </FormField>
          )}

          <div className="flex flex-col gap-3">
            <label className="flex items-center justify-between gap-4 rounded-inner hairline border-ui-border-base px-3.5 py-3">
              <span>
                <span className="block txt-compact-small-plus text-ui-fg-base">Universal</span>
                <span className="block txt-compact-small text-ui-fg-subtle">Fits any car, e.g. engine oil or wiper fluid.</span>
              </span>
              <Controller
                control={control}
                name="isUniversal"
                render={({ field }) => <Switch checked={field.value} onCheckedChange={(v) => field.onChange(Boolean(v))} aria-label="Universal part" />}
              />
            </label>
            {!isUniversal && (
              <FormField label="Compatible Models" required error={errors.modelIds?.message ?? errors.modelIds?.root?.message}>
                {(p) => (
                  <div className="flex flex-col gap-2">
                    <ComboboxInput
                      key={modelIds.length}
                      {...p}
                      value=""
                      onChange={(id) => id && setValue("modelIds", [...modelIds, id], { shouldDirty: true, shouldValidate: formState.isSubmitted })}
                      options={modelOptions}
                      placeholder="Add a model, e.g. Maruti Swift"
                    />
                    {modelIds.length > 0 && (
                      <ul className="flex flex-wrap gap-1.5" aria-label="Selected models">
                        {modelIds.map((id) => (
                          <li key={id} className="inline-flex h-7 items-center gap-1 rounded-control hairline border-ui-border-base bg-ui-bg-component pr-1 pl-2.5 txt-compact-small text-ui-fg-base">
                            {modelLabel.get(id) ?? "Unknown model"}
                            <button
                              type="button"
                              aria-label={`Remove ${modelLabel.get(id) ?? "model"}`}
                              className="inline-flex size-5 items-center justify-center rounded-full text-ui-fg-muted hover:bg-ui-bg-base-hover hover:text-ui-fg-base"
                              onClick={() => setValue("modelIds", modelIds.filter((m) => m !== id), { shouldDirty: true })}
                            >
                              <X className="size-3.5" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </FormField>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <FormField label="Unit" error={errors.unit?.message}>
              {(p) => <FormSelect {...p} control={control} name="unit" options={UNIT_OPTIONS} />}
            </FormField>
            <FormField label="HSN" error={errors.hsnCode?.message}>
              {(p) => <Input {...p} {...register("hsnCode")} inputMode="numeric" maxLength={8} className="font-mono" />}
            </FormField>
            <FormField label="GST Rate" error={errors.taxRate?.message}>
              {(p) => <FormSelect {...p} control={control} name="taxRate" options={TAX_OPTIONS} />}
            </FormField>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <FormField label="Purchase Price" error={errors.purchasePrice?.message}>
              {(p) => <Rupees {...p} {...register("purchasePrice")} />}
            </FormField>
            <FormField label="Selling Price" required error={errors.sellingPrice?.message}>
              {(p) => <Rupees {...p} {...register("sellingPrice")} />}
            </FormField>
            <FormField label="MRP" error={errors.mrp?.message}>
              {(p) => <Rupees {...p} {...register("mrp")} />}
            </FormField>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Reorder Level" error={errors.reorderLevel?.message} help="Shown as low stock at or below this.">
              {(p) => <Input {...p} {...register("reorderLevel")} inputMode="decimal" className="txt-numeric" />}
            </FormField>
            <FormField label="Max Level" error={errors.maxLevel?.message}>
              {(p) => <Input {...p} {...register("maxLevel")} inputMode="decimal" className="txt-numeric" />}
            </FormField>
          </div>
          <div className={partId ? "grid gap-4 sm:grid-cols-2" : "grid gap-4 sm:grid-cols-3"}>
            <FormField label="Rack" error={errors.rack?.message}>
              {(p) => <Input {...p} {...register("rack")} autoComplete="off" placeholder="R2" />}
            </FormField>
            <FormField label="Shelf" error={errors.shelf?.message}>
              {(p) => <Input {...p} {...register("shelf")} autoComplete="off" placeholder="S4" />}
            </FormField>
            {!partId && (
              <FormField label="Opening Stock" error={errors.openingStock?.message}>
                {(p) => <Input {...p} {...register("openingStock")} inputMode="decimal" className="txt-numeric" placeholder="0" />}
              </FormField>
            )}
          </div>
          <FormField label="Description" error={errors.description?.message}>
            {(p) => <Textarea {...p} {...register("description")} rows={3} />}
          </FormField>
        </form>
        <SheetFooter className="flex-row justify-end gap-2 hairline-t border-ui-border-base">
          <Button type="button" variant="transparent" onClick={() => close(false)}>
            Cancel
          </Button>
          <Button type="submit" form="part-form" disabled={pending}>
            {pending ? "Saving…" : partId ? "Save Changes" : "Add Part"}
          </Button>
        </SheetFooter>
        {unsaved.dialog}
      </SheetContent>
    </Sheet>
  );
}
