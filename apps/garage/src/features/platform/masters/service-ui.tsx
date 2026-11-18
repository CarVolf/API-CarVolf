"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, Building2, Pencil, Plus, RotateCcw, Trash2, Wrench } from "lucide-react";
import { columnHelper, DataTable, type Columns } from "@/components/data-table/data-table";
import { FormSelect } from "@/components/forms/fields";
import { FormField } from "@/components/forms/form-field";
import { EmptyState } from "@/components/layout/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { formatDuration, formatINR, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  deleteService,
  deleteServiceCategory,
  moveServiceCategory,
  resetGarageOverrides,
  saveService,
  saveServiceCategory,
  setPlanService,
} from "./service-actions";
import type { CategoryRow, OverrideRow, PlanColumn, ServiceRow } from "./service-queries";
import { categorySchema, formatRate, GST_RATES, MASTER_STATUSES, paiseToRupeesInput, serviceSchema, type CategoryInput, type ServiceInput } from "./schemas";
import { Presence } from "@/components/ui/presence";
import { PresenceFor } from "@/components/ui/presence-for";
import { DeleteDialog, FormDialog, RowActions, useEditing, useSave } from "./ui-kit";
import { masterStatus, markerColor, priceSync } from "@/config/status";
import { ClearFiltersButton } from "@/components/data-table/clear-filters";

const rupees = (paise: number) => formatINR(paise / 100);
const STATUS_OPTIONS = MASTER_STATUSES.map((s) => ({ value: s, label: masterStatus[s].label }));
const GST_OPTIONS = GST_RATES.map((bp) => ({ value: String(bp), label: formatRate(bp) }));

// ---------- Categories ----------

function CategoryDialog({ row, open, onClose }: { row: CategoryRow | null; open: boolean; onClose: () => void }) {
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

/** Category list with keyboard-reachable up/down buttons instead of drag and drop. */
export function CategoryPanel({ categories, activeId }: { categories: CategoryRow[]; activeId?: string }) {
  const router = useRouter();
  const { editing, setEditing, removing, setRemoving } = useEditing<CategoryRow>();
  const [pending, startTransition] = useTransition();
  const [announce, setAnnounce] = useState("");
  const total = categories.reduce((n, c) => n + c.services, 0);

  function move(c: CategoryRow, direction: "up" | "down") {
    startTransition(async () => {
      const r = await moveServiceCategory(c.id, direction);
      if (!r.ok) {
        toast.error(r.message);
        return;
      }
      const i = categories.findIndex((x) => x.id === c.id) + (direction === "up" ? 0 : 2);
      setAnnounce(`${c.name} moved to position ${i}.`);
      router.refresh();
    });
  }

  const itemClass = (active: boolean) =>
    cn(
      "flex min-w-0 flex-1 items-center justify-between gap-2 rounded-inner px-2 py-2 txt-compact-medium text-ui-fg-subtle hover:bg-ui-bg-base-hover hover:text-ui-fg-base",
      active && "bg-ui-bg-highlight text-ui-fg-base",
    );

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2 px-1">
        <h2 className="txt-compact-small-plus text-ui-fg-subtle">Categories</h2>
        <Button size="small" variant="transparent" onClick={() => setEditing("new")}>
          <Plus />
          Add Category
        </Button>
      </div>
      <ol className="flex flex-col gap-0.5">
        <li>
          <Link href="/admin/master/services" className={itemClass(!activeId)} aria-current={!activeId ? "page" : undefined}>
            <span>All Services</span>
            <span className="txt-numeric txt-compact-small">{formatNumber(total)}</span>
          </Link>
        </li>
        {categories.map((c, i) => (
          <li key={c.id} className="group flex items-center gap-0.5">
            <Link href={`/admin/master/services?category=${c.id}`} className={itemClass(activeId === c.id)} aria-current={activeId === c.id ? "page" : undefined}>
              <span className="truncate">{c.name}</span>
              <span className="txt-numeric txt-compact-small">{formatNumber(c.services)}</span>
            </Link>
            <Button size="icon-small" variant="transparent" aria-label={`Move ${c.name} up`} disabled={pending || i === 0} onClick={() => move(c, "up")}>
              <ArrowUp />
            </Button>
            <Button size="icon-small" variant="transparent" aria-label={`Move ${c.name} down`} disabled={pending || i === categories.length - 1} onClick={() => move(c, "down")}>
              <ArrowDown />
            </Button>
            <Button size="icon-small" variant="transparent" aria-label={`Rename ${c.name}`} onClick={() => setEditing(c)}>
              <Pencil />
            </Button>
            {c.services === 0 && (
              <Button size="icon-small" variant="transparent" aria-label={`Delete ${c.name}`} onClick={() => setRemoving({ id: c.id, label: c.name })}>
                <Trash2 />
              </Button>
            )}
          </li>
        ))}
      </ol>
      {categories.length === 0 && <p className="px-1 txt-compact-small text-ui-fg-muted">No categories yet. Add one to start the catalogue.</p>}
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>
      <PresenceFor value={editing}>{(row, o) => <CategoryDialog row={row === "new" ? null : row} open={o} onClose={() => setEditing(null)} />}</PresenceFor>
      <DeleteDialog
        target={removing}
        noun="category"
        description="It has no services, so nothing else changes. This can't be undone."
        onClose={() => setRemoving(null)}
        action={deleteServiceCategory}
      />
    </div>
  );
}

// ---------- Services ----------

function ServiceDialog({ row, categories, defaultCategoryId, open, onClose }: { row: ServiceRow | null; categories: CategoryRow[]; defaultCategoryId?: string; open: boolean; onClose: () => void }) {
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
          minutes: String(row.defaultMinutes),
          taxRate: String(row.taxRate),
          status: row.status,
        }
      : { categoryId: defaultCategoryId ?? "", name: "", description: "", sacCode: "9987", price: "", minutes: "60", taxRate: "1800", status: "active" },
  });
  const e = formState.errors;
  const { pending, run } = useSave(setError, onClose);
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
          {(p) => <Input {...p} {...register("price")} inputMode="decimal" placeholder="1499" className="txt-numeric" />}
        </FormField>
        <FormField label="Time (minutes)" required error={e.minutes?.message}>
          {(p) => <Input {...p} {...register("minutes")} inputMode="numeric" placeholder="60" className="txt-numeric" />}
        </FormField>
        <FormField label="SAC" error={e.sacCode?.message}>
          {(p) => <Input {...p} {...register("sacCode")} inputMode="numeric" maxLength={8} placeholder="9987" className="font-mono" />}
        </FormField>
        <FormField label="GST Rate" required error={e.taxRate?.message}>
          {(p) => <FormSelect {...p} control={control} name="taxRate" options={GST_OPTIONS} />}
        </FormField>
      </div>
    </FormDialog>
  );
}

export function AddServiceButton({ categories, defaultCategoryId }: { categories: CategoryRow[]; defaultCategoryId?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)} disabled={categories.length === 0}>
        <Plus />
        Add Service
      </Button>
      <Presence open={open}>{(o) => <ServiceDialog row={null} categories={categories} defaultCategoryId={defaultCategoryId} open={o} onClose={() => setOpen(false)} />}</Presence>
    </>
  );
}

export function EditServiceButton({ row, categories }: { row: ServiceRow; categories: CategoryRow[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        <Pencil />
        Edit Service
      </Button>
      <Presence open={open}>{(o) => <ServiceDialog row={row} categories={categories} open={o} onClose={() => setOpen(false)} />}</Presence>
    </>
  );
}

const StatusTag = ({ status }: { status: ServiceRow["status"] }) => <Badge color={masterStatus[status].color}>{masterStatus[status].label}</Badge>;
const svcCol = columnHelper<ServiceRow>();

export function ServicesTable({ rows, filtered, categories }: { rows: ServiceRow[]; filtered: boolean; categories: CategoryRow[] }) {
  const router = useRouter();
  const { editing, setEditing, removing, setRemoving } = useEditing<ServiceRow>();
  const columns = useMemo<Columns<ServiceRow>>(
    () => [
      svcCol.accessor("name", {
        header: "Service",
        cell: ({ row }) => (
          <div>
            <div className="txt-compact-small-plus">{row.original.name}</div>
            <div className="txt-compact-xsmall text-ui-fg-muted">{row.original.categoryName}</div>
          </div>
        ),
      }),
      svcCol.accessor("sacCode", { header: "SAC", cell: ({ row }) => <span className="font-mono">{row.original.sacCode ?? "—"}</span> }),
      svcCol.accessor("taxRate", { header: "GST", cell: ({ row }) => formatRate(row.original.taxRate) }),
      svcCol.accessor("defaultPrice", { header: "Default Price", cell: ({ row }) => rupees(row.original.defaultPrice) }),
      svcCol.accessor("defaultMinutes", { header: "Time", cell: ({ row }) => formatDuration(row.original.defaultMinutes) }),
      svcCol.accessor("garages", { header: "Garages", cell: ({ row }) => formatNumber(row.original.garages) }),
      svcCol.accessor("overrides", {
        header: "Overrides",
        cell: ({ row }) =>
          row.original.overrides > 0 ? (
            <Link href={`/admin/master/services/${row.original.id}?changed=1`} className="text-ui-fg-interactive hover:underline">
              {formatNumber(row.original.overrides)}
            </Link>
          ) : (
            <span className="text-ui-fg-muted">0</span>
          ),
      }),
      svcCol.accessor("status", { header: "Status", cell: ({ row }) => <StatusTag status={row.original.status} /> }),
      svcCol.display({
        id: "actions",
        header: () => <span className="sr-only">Actions</span>,
        cell: ({ row }) => (
          <RowActions
            label={row.original.name}
            onEdit={() => setEditing(row.original)}
            onDelete={row.original.garages === 0 ? () => setRemoving({ id: row.original.id, label: row.original.name }) : undefined}
          />
        ),
      }),
    ],
    [setEditing, setRemoving],
  );
  return (
    <>
      <DataTable
        columns={columns}
        data={rows}
        getRowId={(r) => r.id}
        onRowClick={(r) => router.push(`/admin/master/services/${r.id}`)}
        caption="Master services"
        meta={{
          name: { sortKey: "name" },
          defaultPrice: { sortKey: "price", align: "right" },
          defaultMinutes: { sortKey: "minutes", align: "right" },
          garages: { sortKey: "garages", align: "right" },
          overrides: { sortKey: "overrides", align: "right" },
          status: { sortKey: "status" },
          actions: { className: "w-24" },
        }}
        empty={
          filtered ? (
            <EmptyState icon={Wrench} title="No services match" description="Try another name or SAC, or clear the filters." action={<ClearFiltersButton />} />
          ) : (
            <EmptyState icon={Wrench} title="No services in this category" description="Add a service with its default price and time." />
          )
        }
      />
      <PresenceFor value={editing}>{(row, o) => <ServiceDialog row={row === "new" ? null : row} categories={categories} open={o} onClose={() => setEditing(null)} />}</PresenceFor>
      <DeleteDialog
        target={removing}
        noun="service"
        description="No garage offers it. Plan availability for it is removed too. This can't be undone."
        onClose={() => setRemoving(null)}
        action={deleteService}
      />
    </>
  );
}

// ---------- Plan availability ----------

/** Services × plans. A ticked cell means the plan includes the service by default (plan_service). */
export function PlanMatrix({ rows, plans, filtered }: { rows: ServiceRow[]; plans: PlanColumn[]; filtered: boolean }) {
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

  if (rows.length === 0) {
    return filtered ? (
      <EmptyState icon={Wrench} title="No services match" description="Try another name or SAC, or clear the filters." action={<ClearFiltersButton />} />
    ) : (
      <EmptyState icon={Wrench} title="No services yet" description="Add services in the Services tab first." />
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
            <TableHead key={p.id} className="text-center">
              {p.name}
              {!p.isActive && <span className="block txt-compact-xsmall text-ui-fg-muted">Inactive</span>}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((s) => (
          <TableRow key={s.id}>
            <th scope="row" className="px-4 py-3 text-left align-middle font-normal">
              <div className="txt-compact-small-plus">{s.name}</div>
              <div className="txt-compact-xsmall text-ui-fg-muted">{s.categoryName}</div>
            </th>
            {plans.map((p) => {
              const on = s.planIds.includes(p.id);
              return (
                <TableCell key={p.id} className="text-center [&:has([role=checkbox])]:pr-4">
                  <span className="inline-flex size-10 items-center justify-center">
                    <Checkbox
                      checked={on}
                      disabled={busy === `${s.id}:${p.id}`}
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
        <div role="status" className="flex flex-wrap items-center justify-between gap-2 hairline-b border-ui-border-base bg-ui-bg-highlight px-4 py-2.5">
          <span className="txt-compact-small-plus">{selected.size === 1 ? "1 garage selected" : `${formatNumber(selected.size)} garages selected`}</span>
          <div className="flex gap-2">
            <Button size="small" variant="transparent" onClick={() => setSelected(new Set())}>
              Clear Selection
            </Button>
            <Button size="small" variant="secondary" onClick={() => setConfirming(true)}>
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
                    <div className="txt-compact-small-plus">{r.garageName}</div>
                    <div className="font-mono txt-compact-xsmall text-ui-fg-muted">{r.garageCode}</div>
                  </TableCell>
                  <TableCell className="text-ui-fg-subtle">{r.planName ?? "No plan"}</TableCell>
                  <TableCell className={cn("text-right txt-numeric whitespace-nowrap", priceDiff && "txt-compact-medium-plus")}>
                    {r.price != null ? rupees(r.price) : "—"}
                    {r.priceIncludesTax && <span className="block txt-compact-xsmall text-ui-fg-muted">incl. GST</span>}
                  </TableCell>
                  <TableCell className={cn("text-right txt-numeric whitespace-nowrap", timeDiff && "txt-compact-medium-plus")}>{r.minutes != null ? formatDuration(r.minutes) : "—"}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      <Badge color={priceSync[r.changed ? "changed" : "matches"].color}>{priceSync[r.changed ? "changed" : "matches"].label}</Badge>
                      {r.branchRows > 0 && <Badge color={markerColor}>{r.branchRows === 1 ? "1 branch price" : `${r.branchRows} branch prices`}</Badge>}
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
            <legend className="mb-2 txt-compact-small-plus text-ui-fg-subtle">Reset</legend>
            <label className="flex items-center gap-2 txt-compact-medium">
              <Checkbox checked={fields.price} onCheckedChange={(v) => setFields((f) => ({ ...f, price: Boolean(v) }))} />
              Price to {rupees(service.defaultPrice)} (before GST)
            </label>
            <label className="flex items-center gap-2 txt-compact-medium">
              <Checkbox checked={fields.minutes} onCheckedChange={(v) => setFields((f) => ({ ...f, minutes: Boolean(v) }))} />
              Time to {formatDuration(service.defaultMinutes)}
            </label>
          </fieldset>
          <DialogFooter>
            <DialogClose render={<Button variant="transparent" />}>Cancel</DialogClose>
            <Button variant="danger" disabled={pending || (!fields.price && !fields.minutes)} onClick={reset}>
              {pending ? "Resetting…" : "Reset to Master"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
