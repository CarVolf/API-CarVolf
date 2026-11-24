"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Building2, Pencil, Plus, RefreshCw, RotateCcw, Wrench, X } from "lucide-react";
import { FormCombobox, FormSelect } from "@/components/forms/fields";
import { FormField } from "@/components/forms/form-field";
import { EmptyState } from "@/components/layout/empty-state";
import { StatusBadge } from "@/components/carvolf/status-badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { formatDuration, formatINR, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  resetGarageOverrides,
  saveService,
  saveServiceCategory,
  setPlanService,
  offerAllServicesOnPlan,
  syncServicesToGarages,
} from "./service-actions";
import type { CategoryRow, OverrideRow, PlanColumn, ServiceRow } from "./service-queries";
import { categorySchema, formatRate, GST_RATES, MASTER_STATUSES, paiseToRupeesInput, serviceSchema, timeForForm, toMinutes, type CategoryInput, type ServiceInput } from "./schemas";
import { Presence } from "@/components/ui/presence";
import { FormDialog, useSave } from "./ui-kit";
import { masterStatus, markerColor, priceSync } from "@/config/status";
import { ClearFiltersButton } from "@/components/data-table/clear-filters";

const rupees = (paise: number) => formatINR(paise / 100);
const STATUS_OPTIONS = MASTER_STATUSES.map((s) => ({ value: s, label: masterStatus[s].label }));
const GST_OPTIONS = GST_RATES.map((bp) => ({ value: String(bp), label: formatRate(bp) }));
const TIME_UNIT_OPTIONS = [
  { value: "min", label: "Minutes" },
  { value: "hr", label: "Hours" },
];

// ---------- Categories ----------

export function CategoryDialog({ row, open, onClose }: { row: CategoryRow | null; open: boolean; onClose: () => void }) {
  const { register, handleSubmit, formState, setError } = useForm<CategoryInput>({
    resolver: zodResolver(categorySchema, undefined, { raw: true }) as never,
    defaultValues: { name: row?.name ?? "" },
  });
  const { pending, run } = useSave(setError, onClose);
  return (
    <FormDialog
      title={row ? `Rename ${row.name}` : "Add Category"}
      formId="category-form"
      submitLabel={row ? "Save Category" : "Add Category"}
      pending={pending}
      open={open}
      onClose={onClose}
      onSubmit={handleSubmit((v) => run(() => saveServiceCategory(row?.id ?? null, v)))}
    >
      <FormField label="Name" required error={formState.errors.name?.message}>
        {(p) => <Input {...p} {...register("name")} placeholder="AC Work" autoComplete="off" />}
      </FormField>
    </FormDialog>
  );
}

// ---------- Services ----------

export type PartTypeOption = { value: string; label: string };

export function ServiceDialog({
  row,
  categories,
  partTypes,
  defaultCategoryId,
  open,
  onClose,
}: {
  row: ServiceRow | null;
  categories: CategoryRow[];
  partTypes: PartTypeOption[];
  defaultCategoryId?: string;
  open: boolean;
  onClose: () => void;
}) {
  const categoryOptions = useMemo(() => categories.map((c) => ({ value: c.id, label: c.name })), [categories]);
  const { register, handleSubmit, control, formState, setError } = useForm<ServiceInput>({
    resolver: zodResolver(serviceSchema, undefined, { raw: true }) as never,
    defaultValues: row
      ? {
          categoryId: row.categoryId,
          name: row.name,
          description: row.description ?? "",
          sacCode: row.sacCode ?? "",
          price: paiseToRupeesInput(row.defaultPrice),
          ...timeForForm(row.defaultMinutes),
          taxRate: String(row.taxRate),
          status: row.status,
          parts: row.parts.map((p) => ({ partCategoryId: p.partCategoryId, quantity: p.quantity.replace(/\.?0+$/, "") || "1" })),
        }
      : { categoryId: defaultCategoryId ?? "", name: "", description: "", sacCode: "9987", price: "", minutes: "1", timeUnit: "hr", taxRate: "1800", status: "active", parts: [] },
  });
  const partRows = useFieldArray({ control, name: "parts" });
  const e = formState.errors;
  const { pending, run } = useSave(setError, onClose);
  const [typed, unit] = useWatch({ control, name: ["minutes", "timeUnit"] });
  const total = toMinutes(typed ?? "", unit ?? "min");
  const timeHelp = total && total >= 5 ? `= ${formatDuration(total)}` : undefined;
  return (
    <FormDialog
      wide
      title={row ? `Edit ${row.name}` : "Add Service"}
      description={row && row.garages > 0 ? "Garages keep their own price and time. Use Garage Overrides to reset them." : undefined}
      formId="service-form"
      submitLabel={row ? "Save Service" : "Add Service"}
      pending={pending}
      open={open}
      onClose={onClose}
      onSubmit={handleSubmit((v) => run(() => saveService(row?.id ?? null, v)))}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Category" required error={e.categoryId?.message}>
          {(p) => <FormSelect {...p} control={control} name="categoryId" options={categoryOptions} />}
        </FormField>
        <FormField label="Status" required error={e.status?.message}>
          {(p) => <FormSelect {...p} control={control} name="status" options={STATUS_OPTIONS} />}
        </FormField>
      </div>
      <FormField label="Service Name" required error={e.name?.message}>
        {(p) => <Input {...p} {...register("name")} placeholder="Brake pad replacement — front" autoComplete="off" />}
      </FormField>
      <FormField label="Description" error={e.description?.message}>
        {(p) => <Textarea {...p} {...register("description")} rows={2} />}
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Default Price (₹)" required error={e.price?.message} help="Before GST">
          {(p) => <Input {...p} {...register("price")} inputMode="decimal" placeholder="1499" className="tabular-nums" />}
        </FormField>
        <FormField label="Time" required error={e.minutes?.message} help={timeHelp}>
          {(p) => (
            <div className="flex gap-2">
              <Input {...p} {...register("minutes")} inputMode="decimal" placeholder={unit === "hr" ? "1.5" : "45"} className="min-w-0 flex-1 tabular-nums" />
              <div className="w-32 shrink-0">
                <FormSelect control={control} name="timeUnit" options={TIME_UNIT_OPTIONS} aria-label="Time unit" />
              </div>
            </div>
          )}
        </FormField>
        <FormField label="SAC" error={e.sacCode?.message}>
          {(p) => <Input {...p} {...register("sacCode")} inputMode="numeric" maxLength={8} placeholder="9987" className="font-mono" />}
        </FormField>
        <FormField label="GST Rate" required error={e.taxRate?.message}>
          {(p) => <FormSelect {...p} control={control} name="taxRate" options={GST_OPTIONS} />}
        </FormField>
      </div>
      <fieldset className="flex flex-col gap-3 rounded-lg border border-border p-4">
        <legend className="px-1 text-sm font-medium">Parts Used</legend>
        <p className="-mt-1 text-xs text-muted-foreground">
          Part types and how many. Each garage picks its own stock part for each type; a job card adds them with the service.
        </p>
        {partRows.fields.map((f, i) => (
          <div key={f.id} className="grid grid-cols-[minmax(0,1fr)_7rem_auto] items-start gap-2">
            <FormField label={`Part type ${i + 1}`} hideLabel error={e.parts?.[i]?.partCategoryId?.message}>
              {(p) => <FormCombobox {...p} control={control} name={`parts.${i}.partCategoryId`} options={partTypes} placeholder="Choose part type" emptyText="No part type with that name." />}
            </FormField>
            <FormField label={`Quantity ${i + 1}`} hideLabel error={e.parts?.[i]?.quantity?.message}>
              {(p) => <Input {...p} {...register(`parts.${i}.quantity`)} inputMode="decimal" placeholder="Qty" className="tabular-nums" />}
            </FormField>
            <Button type="button" variant="ghost" size="icon-sm" className="mt-1.5" aria-label={`Remove part type ${i + 1}`} onClick={() => partRows.remove(i)}>
              <X />
            </Button>
          </div>
        ))}
        {e.parts?.message && <p className="text-sm text-destructive">{e.parts.message}</p>}
        <Button type="button" variant="outline" size="sm" className="self-start" disabled={partTypes.length === 0} onClick={() => partRows.append({ partCategoryId: "", quantity: "1" })}>
          <Plus />
          Add Part Type
        </Button>
        {partTypes.length === 0 && <p className="text-xs text-muted-foreground">Add part categories in Parts Master first.</p>}
      </fieldset>
    </FormDialog>
  );
}

export function AddServiceButton({ categories, partTypes, defaultCategoryId }: { categories: CategoryRow[]; partTypes: PartTypeOption[]; defaultCategoryId?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)} disabled={categories.length === 0}>
        <Plus />
        Add Service
      </Button>
      <Presence open={open}>{(o) => <ServiceDialog row={null} categories={categories} partTypes={partTypes} defaultCategoryId={defaultCategoryId} open={o} onClose={() => setOpen(false)} />}</Presence>
    </>
  );
}

export function EditServiceButton({ row, categories, partTypes }: { row: ServiceRow; categories: CategoryRow[]; partTypes: PartTypeOption[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <Pencil />
        Edit Service
      </Button>
      <Presence open={open}>{(o) => <ServiceDialog row={row} categories={categories} partTypes={partTypes} open={o} onClose={() => setOpen(false)} />}</Presence>
    </>
  );
}

// ---------- Plan availability ----------

/** Services × plans. A ticked cell means the plan includes the service by default (plan_service). */
export function PlanMatrix({ rows, plans, filtered, canEdit }: { rows: ServiceRow[]; plans: PlanColumn[]; filtered: boolean; canEdit: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  function toggle(service: ServiceRow, p: PlanColumn, enabled: boolean) {
    const key = `${service.id}:${p.id}`;
    setBusy(key);
    startTransition(async () => {
      const r = await setPlanService(service.id, p.id, enabled);
      setBusy(null);
      if (!r.ok) {
        toast.error(r.message);
        return;
      }
      router.refresh();
    });
  }

  function offerAll(p: PlanColumn) {
    startTransition(async () => {
      const r = await offerAllServicesOnPlan(p.id);
      if (!r.ok) {
        toast.error(r.message);
        return;
      }
      if (r.message) toast.success(r.message);
      router.refresh();
    });
  }

  if (rows.length === 0) {
    return filtered ? (
      <EmptyState icon={Wrench} title="No services match" description="Try another name or SAC, or clear the filters." action={<ClearFiltersButton />} />
    ) : (
      <EmptyState icon={Wrench} title="No services yet" description="Add services in Master DB → Service Master first." />
    );
  }
  if (plans.length === 0) return <EmptyState icon={Wrench} title="No plans yet" description="Plans are created in the Plans area." />;

  return (
    <Table label="Plan availability by service">
      <caption className="sr-only">Plan availability by service</caption>
      <TableHeader>
        <TableRow>
          <TableHead>Service</TableHead>
          {plans.map((p) => (
            <TableHead key={p.id} className="text-center align-top">
              {p.name}
              {!p.isActive && <span className="block text-xs font-normal text-muted-foreground">Inactive</span>}
              {p.allServices ? (
                <span className="block text-xs font-normal text-muted-foreground">All active services</span>
              ) : canEdit ? (
                <button type="button" className="block w-full text-xs font-normal text-primary hover:underline" onClick={() => offerAll(p)}>
                  Use All Services
                </button>
              ) : (
                <span className="block text-xs font-normal text-muted-foreground">Own list</span>
              )}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((s) => (
          <TableRow key={s.id}>
            <th scope="row" className="px-4 py-3 text-left align-middle font-normal">
              <div className="text-sm font-medium">{s.name}</div>
              <div className="text-xs text-muted-foreground">{s.categoryName}</div>
            </th>
            {plans.map((p) => {
              // No list of its own: the plan offers every active service.
              const on = p.allServices ? s.status === "active" : s.planIds.includes(p.id);
              return (
                <TableCell key={p.id} className="text-center [&:has([role=checkbox])]:pr-4">
                  <span className="inline-flex size-10 items-center justify-center">
                    <Checkbox
                      checked={on}
                      disabled={!canEdit || busy === `${s.id}:${p.id}`}
                      onCheckedChange={(v) => toggle(s, p, Boolean(v))}
                      aria-label={`${s.name} in the ${p.name} plan`}
                    />
                  </span>
                </TableCell>
              );
            })}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

// ---------- Garage overrides ----------

export function GarageOverrides({ service, rows, filtered }: { service: ServiceRow; rows: OverrideRow[]; filtered: boolean }) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirming, setConfirming] = useState(false);
  const [fields, setFields] = useState({ price: true, minutes: true });
  const [pending, startTransition] = useTransition();
  const selectable = rows.filter((r) => r.changed);
  const allSelected = selectable.length > 0 && selectable.every((r) => selected.has(r.garageId));
  const chosen = rows.filter((r) => selected.has(r.garageId));

  function toggle(id: string, on: boolean) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function reset() {
    const picked = (["price", "minutes"] as const).filter((f) => fields[f]);
    startTransition(async () => {
      const r = await resetGarageOverrides({ serviceId: service.id, garageIds: [...selected], fields: picked });
      if (!r.ok) {
        toast.error(r.message);
        return;
      }
      toast.success(r.message ?? "Reset.");
      setConfirming(false);
      setSelected(new Set());
      router.refresh();
    });
  }

  return (
    <>
      {selected.size > 0 && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-info-subtle px-4 py-2.5">
          <span className="text-sm font-medium">{selected.size === 1 ? "1 garage selected" : `${formatNumber(selected.size)} garages selected`}</span>
          <div className="flex gap-2">
            <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
              Clear Selection
            </Button>
            <Button size="sm" variant="outline" onClick={() => setConfirming(true)}>
              <RotateCcw />
              Reset to Master
            </Button>
          </div>
        </div>
      )}
      {rows.length === 0 ? (
        filtered ? (
          <EmptyState icon={Building2} title="No garages match" description="Try another garage name or code, or show all garages." action={<ClearFiltersButton />} />
        ) : (
          <EmptyState icon={Building2} title="No garage offers this service" description="Garages add it to their catalogue from the master." />
        )
      ) : (
        <Table label={`Garages offering ${service.name}`}>
          <caption className="sr-only">Garages offering {service.name}</caption>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10">
                <Checkbox
                  checked={allSelected}
                  disabled={selectable.length === 0}
                  onCheckedChange={(v) => setSelected(v ? new Set(selectable.map((r) => r.garageId)) : new Set())}
                  aria-label="Select every changed garage on this page"
                />
              </TableHead>
              <TableHead>Garage</TableHead>
              <TableHead>Plan</TableHead>
              <TableHead className="text-right">Price</TableHead>
              <TableHead className="text-right">Time</TableHead>
              <TableHead>Against Master</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => {
              const priceDiff = r.price != null && r.price !== service.defaultPrice;
              const timeDiff = r.minutes != null && r.minutes !== service.defaultMinutes;
              return (
                <TableRow key={r.garageId}>
                  <TableCell>
                    <Checkbox
                      checked={selected.has(r.garageId)}
                      disabled={!r.changed}
                      onCheckedChange={(v) => toggle(r.garageId, Boolean(v))}
                      aria-label={`Select ${r.garageName}`}
                    />
                  </TableCell>
                  <TableCell>
                    <div className="text-sm font-medium">{r.garageName}</div>
                    <div className="font-mono text-xs text-muted-foreground">{r.garageCode}</div>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{r.planName ?? "No plan"}</TableCell>
                  <TableCell className={cn("text-right tabular-nums whitespace-nowrap", priceDiff && "text-sm font-medium")}>
                    {r.price != null ? rupees(r.price) : "—"}
                    {r.priceIncludesTax && <span className="block text-xs text-muted-foreground">incl. GST</span>}
                  </TableCell>
                  <TableCell className={cn("text-right tabular-nums whitespace-nowrap", timeDiff && "text-sm font-medium")}>{r.minutes != null ? formatDuration(r.minutes) : "—"}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      <StatusBadge tone={priceSync[r.changed ? "changed" : "matches"].color}>{priceSync[r.changed ? "changed" : "matches"].label}</StatusBadge>
                      {r.branchRows > 0 && <StatusBadge tone={markerColor}>{r.branchRows === 1 ? "1 branch price" : `${r.branchRows} branch prices`}</StatusBadge>}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}

      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              Reset {service.name} for {chosen.length === 1 ? chosen[0]!.garageName : `${formatNumber(selected.size)} garages`}?
            </DialogTitle>
            <DialogDescription>
              Their own value is replaced with the master default, including branch prices. Estimates and invoices already raised keep their amounts. Each garage&apos;s activity log records the change.
            </DialogDescription>
          </DialogHeader>
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-2 text-sm font-medium text-muted-foreground">Reset</legend>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={fields.price} onCheckedChange={(v) => setFields((f) => ({ ...f, price: Boolean(v) }))} />
              Price to {rupees(service.defaultPrice)} (before GST)
            </label>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={fields.minutes} onCheckedChange={(v) => setFields((f) => ({ ...f, minutes: Boolean(v) }))} />
              Time to {formatDuration(service.defaultMinutes)}
            </label>
          </fieldset>
          <DialogFooter>
            <DialogClose asChild><Button variant="ghost">Cancel</Button></DialogClose>
            <Button variant="destructive" disabled={pending || (!fields.price && !fields.minutes)} onClick={reset}>
              {pending ? "Resetting…" : "Reset to Master"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Super Admin: bring every garage's services back in line with Service Master, after a confirm. */
export function SyncToGaragesButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, start] = useTransition();
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <RefreshCw />
        Sync to Garages
      </Button>
      <Presence open={open}>
        {(o) => (
          <Dialog open={o} onOpenChange={(v) => !v && setOpen(false)}>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>Sync services to every garage?</DialogTitle>
                <DialogDescription>
                  Each garage&apos;s services take the Service Master name, category, SAC, price, time and GST. Services its plan offers are added; inactive services
                  or ones its plan doesn&apos;t offer are hidden. Saved job cards, estimates and invoices don&apos;t change.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <DialogClose asChild>
                  <Button variant="ghost">Cancel</Button>
                </DialogClose>
                <Button
                  disabled={busy}
                  onClick={() =>
                    start(async () => {
                      const r = await syncServicesToGarages();
                      if (!r.ok) {
                        toast.error(r.message);
                        return;
                      }
                      toast.success(r.message);
                      setOpen(false);
                      router.refresh();
                    })
                  }
                >
                  {busy ? "Syncing…" : "Sync to Garages"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
      </Presence>
    </>
  );
}
