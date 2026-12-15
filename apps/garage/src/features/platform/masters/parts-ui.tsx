"use client";

import { useMemo, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Cog, Plus } from "lucide-react";
import { columnHelper, DataTable, type Columns } from "@/components/data-table/data-table";
import { FormSelect } from "@/components/forms/fields";
import { FormField } from "@/components/forms/form-field";
import { EmptyState } from "@/components/layout/empty-state";
import { StatusBadge } from "@/components/carvolf/status-badge";
import { Button } from "@bms-carvolf/ui/button";
import { Checkbox } from "@bms-carvolf/ui/checkbox";
import { Input } from "@bms-carvolf/ui/input";
import { formatNumber } from "@bms-carvolf/utils/format";
import { deletePartBrand, deletePartCategory, savePartBrand, savePartCategory } from "@bms-carvolf/core/features/platform/masters/parts-actions";
import type { PartBrandRow, PartCategoryRow } from "@bms-carvolf/core/features/platform/masters/parts-queries";
import { formatRate, GST_RATES, partBrandSchema, partCategorySchema, type PartBrandInput, type PartCategoryInput } from "@bms-carvolf/core/features/platform/masters/schemas";
import { Presence } from "@bms-carvolf/ui/presence";
import { PresenceFor } from "@bms-carvolf/ui/presence-for";
import { DeleteDialog, FormDialog, RowActions, useEditing, useSave } from "./ui-kit";
import { markerColor } from "@bms-carvolf/core/config/status";
import { ClearFiltersButton } from "@/components/data-table/clear-filters";

const RATE_OPTIONS = [{ value: "", label: "Not set" }, ...GST_RATES.map((bp) => ({ value: String(bp), label: formatRate(bp) }))];

function CategoryDialog({ row, open, onClose }: { row: PartCategoryRow | null; open: boolean; onClose: () => void }) {
  const { register, handleSubmit, control, formState, setError } = useForm<PartCategoryInput>({
    resolver: zodResolver(partCategorySchema, undefined, { raw: true }) as never,
    defaultValues: row
      ? { name: row.name, hsnCode: row.hsnCode ?? "", defaultTaxRate: row.defaultTaxRate == null ? "" : String(row.defaultTaxRate) }
      : { name: "", hsnCode: "", defaultTaxRate: "1800" },
  });
  const e = formState.errors;
  const { pending, run } = useSave(setError, onClose);
  return (
    <FormDialog
      title={row ? `Edit ${row.name}` : "Add Part Category"}
      description="Garages pick this when adding a part; the HSN and rate fill in as defaults. Confirm rates with a CA."
      formId="part-category-form"
      submitLabel={row ? "Save Category" : "Add Category"}
      pending={pending}
      open={open}
      onClose={onClose}
      onSubmit={handleSubmit((v) => run(() => savePartCategory(row?.id ?? null, v)))}
    >
      <FormField label="Name" required error={e.name?.message}>
        {(p) => <Input {...p} {...register("name")} placeholder="Brake System" autoComplete="off" />}
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="HSN" error={e.hsnCode?.message}>
          {(p) => <Input {...p} {...register("hsnCode")} inputMode="numeric" maxLength={8} placeholder="8708" className="font-mono" />}
        </FormField>
        <FormField label="Default GST Rate" error={e.defaultTaxRate?.message}>
          {(p) => <FormSelect {...p} control={control} name="defaultTaxRate" options={RATE_OPTIONS} />}
        </FormField>
      </div>
    </FormDialog>
  );
}

function BrandDialog({ row, open, onClose }: { row: PartBrandRow | null; open: boolean; onClose: () => void }) {
  const { register, handleSubmit, control, formState, setError } = useForm<PartBrandInput>({
    resolver: zodResolver(partBrandSchema, undefined, { raw: true }) as never,
    defaultValues: row ? { name: row.name, isOem: row.isOem } : { name: "", isOem: false },
  });
  const { pending, run } = useSave(setError, onClose);
  return (
    <FormDialog
      title={row ? `Edit ${row.name}` : "Add Brand"}
      formId="part-brand-form"
      submitLabel={row ? "Save Brand" : "Add Brand"}
      pending={pending}
      open={open}
      onClose={onClose}
      onSubmit={handleSubmit((v) => run(() => savePartBrand(row?.id ?? null, v)))}
    >
      <FormField label="Name" required error={formState.errors.name?.message}>
        {(p) => <Input {...p} {...register("name")} placeholder="Bosch" autoComplete="off" />}
      </FormField>
      <Controller
        control={control}
        name="isOem"
        render={({ field }) => (
          <label className="flex items-center gap-2 text-sm text-foreground">
            <Checkbox checked={Boolean(field.value)} onCheckedChange={(v) => field.onChange(Boolean(v))} />
            OEM (vehicle maker&apos;s genuine parts)
          </label>
        )}
      />
    </FormDialog>
  );
}

export function AddPartsMasterButton({ kind }: { kind: "category" | "brand" }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus />
        {kind === "category" ? "Add Category" : "Add Brand"}
      </Button>
      {kind === "category" && <Presence open={open}>{(o) => <CategoryDialog row={null} open={o} onClose={() => setOpen(false)} />}</Presence>}
      {kind === "brand" && <Presence open={open}>{(o) => <BrandDialog row={null} open={o} onClose={() => setOpen(false)} />}</Presence>}
    </>
  );
}

const Parts = ({ n }: { n: number }) => <span className="tabular-nums text-muted-foreground">{formatNumber(n)}</span>;

const catCol = columnHelper<PartCategoryRow>();
export function PartCategoriesTable({ rows, filtered }: { rows: PartCategoryRow[]; filtered: boolean }) {
  const { editing, setEditing, removing, setRemoving } = useEditing<PartCategoryRow>();
  const columns = useMemo<Columns<PartCategoryRow>>(
    () => [
      catCol.accessor("name", { header: "Category", cell: ({ row }) => <span className="text-sm font-medium">{row.original.name}</span> }),
      catCol.accessor("hsnCode", { header: "HSN", cell: ({ row }) => <span className="font-mono">{row.original.hsnCode ?? "—"}</span> }),
      catCol.accessor("defaultTaxRate", { header: "Default GST", cell: ({ row }) => formatRate(row.original.defaultTaxRate) }),
      catCol.accessor("parts", { header: "Parts in Garages", cell: ({ row }) => <Parts n={row.original.parts} /> }),
      catCol.display({
        id: "actions",
        header: () => <span className="sr-only">Actions</span>,
        cell: ({ row }) => (
          <RowActions
            label={row.original.name}
            onEdit={() => setEditing(row.original)}
            onDelete={() =>
              setRemoving(
                row.original.parts > 0
                  ? { id: row.original.id, label: row.original.name, blocked: `Garages file ${formatNumber(row.original.parts)} ${row.original.parts === 1 ? "part" : "parts"} under it, so it stays.` }
                  : { id: row.original.id, label: row.original.name },
              )
            }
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
        caption="Part categories"
        meta={{ name: { sortKey: "name" }, hsnCode: { sortKey: "hsn" }, defaultTaxRate: { sortKey: "rate", align: "right" }, parts: { sortKey: "parts", align: "right" }, actions: { className: "w-24" } }}
        empty={
          filtered ? (
            <EmptyState icon={Cog} title="No categories match" description="Try another name or HSN." action={<ClearFiltersButton />} />
          ) : (
            <EmptyState icon={Cog} title="No part categories yet" description="Add categories such as Brake System with their HSN and GST rate." />
          )
        }
      />
      <PresenceFor value={editing}>{(row, o) => <CategoryDialog row={row === "new" ? null : row} open={o} onClose={() => setEditing(null)} />}</PresenceFor>
      <DeleteDialog target={removing} noun="part category" description="No garage part uses it. This can't be undone." onClose={() => setRemoving(null)} action={deletePartCategory} />
    </>
  );
}

const brandCol = columnHelper<PartBrandRow>();
export function PartBrandsTable({ rows, filtered }: { rows: PartBrandRow[]; filtered: boolean }) {
  const { editing, setEditing, removing, setRemoving } = useEditing<PartBrandRow>();
  const columns = useMemo<Columns<PartBrandRow>>(
    () => [
      brandCol.accessor("name", { header: "Brand", cell: ({ row }) => <span className="text-sm font-medium">{row.original.name}</span> }),
      brandCol.accessor("isOem", { header: "Type", cell: ({ row }) => <StatusBadge tone={markerColor}>{row.original.isOem ? "OEM" : "Aftermarket"}</StatusBadge> }),
      brandCol.accessor("parts", { header: "Parts in Garages", cell: ({ row }) => <Parts n={row.original.parts} /> }),
      brandCol.display({
        id: "actions",
        header: () => <span className="sr-only">Actions</span>,
        cell: ({ row }) => (
          <RowActions
            label={row.original.name}
            onEdit={() => setEditing(row.original)}
            onDelete={() =>
              setRemoving(
                row.original.parts > 0
                  ? { id: row.original.id, label: row.original.name, blocked: `Garages stock ${formatNumber(row.original.parts)} ${row.original.parts === 1 ? "part" : "parts"} of this brand, so it stays.` }
                  : { id: row.original.id, label: row.original.name },
              )
            }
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
        caption="Part brands"
        meta={{ name: { sortKey: "name" }, parts: { sortKey: "parts", align: "right" }, actions: { className: "w-24" } }}
        empty={
          filtered ? (
            <EmptyState icon={Cog} title="No brands match" description="Try another name, or clear the filter." action={<ClearFiltersButton />} />
          ) : (
            <EmptyState icon={Cog} title="No brands yet" description="Add the part brands garages stock, marking OEM brands." />
          )
        }
      />
      <PresenceFor value={editing}>{(row, o) => <BrandDialog row={row === "new" ? null : row} open={o} onClose={() => setEditing(null)} />}</PresenceFor>
      <DeleteDialog target={removing} noun="brand" description="No garage part uses it. This can't be undone." onClose={() => setRemoving(null)} action={deletePartBrand} />
    </>
  );
}
