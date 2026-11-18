"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Tag, Tags } from "lucide-react";
import { FormSelect } from "@/components/forms/fields";
import { FormField } from "@/components/forms/form-field";
import { EmptyState } from "@/components/layout/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PresenceFor } from "@/components/ui/presence-for";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatRate, GST_RATES } from "@/features/platform/masters/schemas";
import { DeleteDialog, FormDialog, RowActions, useEditing, useSave } from "@/features/platform/masters/ui-kit";
import { formatNumber } from "@/lib/format";
import { deleteGaragePartBrand, deleteGaragePartCategory, saveGaragePartBrand, saveGaragePartCategory } from "./parts-master-actions";
import {
  garagePartBrandSchema,
  garagePartCategorySchema,
  type GaragePartBrandInput,
  type GaragePartBrandRow,
  type GaragePartCategoryInput,
  type GaragePartCategoryRow,
} from "./parts-master-schemas";

const RATE_OPTIONS = [{ value: "", label: "Not set" }, ...GST_RATES.map((bp) => ({ value: String(bp), label: formatRate(bp) }))];
const plural = (n: number, one: string, many = `${one}s`) => `${formatNumber(n)} ${n === 1 ? one : many}`;

/**
 * Settings → Parts Master: categories and brands only this garage uses. They sit beside the
 * shared CarVolf lists in the part drawer; a category's HSN and GST rate fill in as defaults.
 */
export function PartsMaster({
  categories,
  brands,
  shared,
  canEdit,
}: {
  categories: GaragePartCategoryRow[];
  brands: GaragePartBrandRow[];
  shared: { categories: number; brands: number };
  canEdit: boolean;
}) {
  return (
    <div className="flex flex-col gap-6">
      <p className="txt-compact-small text-ui-fg-subtle">
        Add the categories and brands your garage uses that aren&apos;t in the CarVolf lists ({plural(shared.categories, "category", "categories")}, {plural(shared.brands, "brand")}). They show up
        beside them when adding a part.
      </p>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <CategoriesSection rows={categories} canEdit={canEdit} />
        <BrandsSection rows={brands} canEdit={canEdit} />
      </div>
    </div>
  );
}

function SectionHeader({ title, action }: { title: string; action?: React.ReactNode }) {
  return (
    <div className="flex min-h-10 items-center justify-between gap-3">
      <h2 className="h3-core text-ui-fg-base">{title}</h2>
      {action}
    </div>
  );
}

const Parts = ({ n }: { n: number }) => <span className="txt-numeric text-ui-fg-subtle">{formatNumber(n)}</span>;

function CategoriesSection({ rows, canEdit }: { rows: GaragePartCategoryRow[]; canEdit: boolean }) {
  const { editing, setEditing, removing, setRemoving } = useEditing<GaragePartCategoryRow>();
  return (
    <section className="flex flex-col gap-3" aria-label="Your part categories">
      <SectionHeader
        title="Categories"
        action={
          canEdit && (
            <Button variant="secondary" onClick={() => setEditing("new")}>
              <Plus />
              Add Category
            </Button>
          )
        }
      />
      <div className="overflow-hidden rounded-card hairline border-ui-border-base bg-ui-bg-base">
        {rows.length === 0 ? (
          <EmptyState icon={Tags} title="No categories of your own" description="The CarVolf categories cover most parts. Add one here when yours isn't listed." />
        ) : (
          <Table label="Your part categories">
            <TableHeader>
              <TableRow>
                <TableHead>Category</TableHead>
                <TableHead>HSN</TableHead>
                <TableHead className="text-right">GST</TableHead>
                <TableHead className="text-right">Parts</TableHead>
                {canEdit && (
                  <TableHead>
                    <span className="sr-only">Actions</span>
                  </TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="txt-compact-small-plus">{r.name}</TableCell>
                  <TableCell className="font-mono">{r.hsnCode ?? "—"}</TableCell>
                  <TableCell className="text-right txt-numeric">{formatRate(r.defaultTaxRate)}</TableCell>
                  <TableCell className="text-right">
                    <Parts n={r.parts} />
                  </TableCell>
                  {canEdit && (
                    <TableCell className="w-24 py-1.5">
                      <RowActions
                        label={r.name}
                        onEdit={() => setEditing(r)}
                        onDelete={r.parts === 0 ? () => setRemoving({ id: r.id, label: r.name }) : undefined}
                      />
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>
      <PresenceFor value={editing}>{(row, o) => <CategoryDialog row={row === "new" ? null : row} open={o} onClose={() => setEditing(null)} />}</PresenceFor>
      <DeleteDialog target={removing} noun="category" description="No part uses it. This can't be undone." onClose={() => setRemoving(null)} action={deleteGaragePartCategory} />
    </section>
  );
}

function BrandsSection({ rows, canEdit }: { rows: GaragePartBrandRow[]; canEdit: boolean }) {
  const { editing, setEditing, removing, setRemoving } = useEditing<GaragePartBrandRow>();
  return (
    <section className="flex flex-col gap-3" aria-label="Your part brands">
      <SectionHeader
        title="Brands"
        action={
          canEdit && (
            <Button variant="secondary" onClick={() => setEditing("new")}>
              <Plus />
              Add Brand
            </Button>
          )
        }
      />
      <div className="overflow-hidden rounded-card hairline border-ui-border-base bg-ui-bg-base">
        {rows.length === 0 ? (
          <EmptyState icon={Tag} title="No brands of your own" description="Add a local or private-label brand you stock often, so it's one pick instead of typing it each time." />
        ) : (
          <Table label="Your part brands">
            <TableHeader>
              <TableRow>
                <TableHead>Brand</TableHead>
                <TableHead className="text-right">Parts</TableHead>
                {canEdit && (
                  <TableHead>
                    <span className="sr-only">Actions</span>
                  </TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="txt-compact-small-plus">{r.name}</TableCell>
                  <TableCell className="text-right">
                    <Parts n={r.parts} />
                  </TableCell>
                  {canEdit && (
                    <TableCell className="w-24 py-1.5">
                      <RowActions
                        label={r.name}
                        onEdit={() => setEditing(r)}
                        onDelete={r.parts === 0 ? () => setRemoving({ id: r.id, label: r.name }) : undefined}
                      />
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>
      <PresenceFor value={editing}>{(row, o) => <BrandDialog row={row === "new" ? null : row} open={o} onClose={() => setEditing(null)} />}</PresenceFor>
      <DeleteDialog target={removing} noun="brand" description="No part uses it. This can't be undone." onClose={() => setRemoving(null)} action={deleteGaragePartBrand} />
    </section>
  );
}

function CategoryDialog({ row, open, onClose }: { row: GaragePartCategoryRow | null; open: boolean; onClose: () => void }) {
  const { register, handleSubmit, control, formState, setError } = useForm<GaragePartCategoryInput>({
    resolver: zodResolver(garagePartCategorySchema, undefined, { raw: true }) as never,
    defaultValues: row
      ? { name: row.name, hsnCode: row.hsnCode ?? "", defaultTaxRate: row.defaultTaxRate == null ? "" : String(row.defaultTaxRate) }
      : { name: "", hsnCode: "", defaultTaxRate: "1800" },
  });
  const e = formState.errors;
  const { pending, run } = useSave(setError, onClose);
  return (
    <FormDialog
      title={row ? `Edit ${row.name}` : "Add Category"}
      description={
        row && row.parts > 0
          ? `Renaming updates the ${plural(row.parts, "part")} filed under it. Confirm rates with your CA.`
          : "The HSN and GST rate fill in when you pick this for a part. Confirm rates with your CA."
      }
      formId="garage-part-category-form"
      submitLabel={row ? "Save Category" : "Add Category"}
      pending={pending}
      open={open}
      onClose={onClose}
      onSubmit={handleSubmit((v) => run(() => saveGaragePartCategory(row?.id ?? null, v)))}
    >
      <FormField label="Name" required error={e.name?.message}>
        {(p) => <Input {...p} {...register("name")} placeholder="Clutch Kits" autoComplete="off" />}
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

function BrandDialog({ row, open, onClose }: { row: GaragePartBrandRow | null; open: boolean; onClose: () => void }) {
  const { register, handleSubmit, formState, setError } = useForm<GaragePartBrandInput>({
    resolver: zodResolver(garagePartBrandSchema, undefined, { raw: true }) as never,
    defaultValues: { name: row?.name ?? "" },
  });
  const { pending, run } = useSave(setError, onClose);
  return (
    <FormDialog
      title={row ? `Edit ${row.name}` : "Add Brand"}
      description={row && row.parts > 0 ? `Renaming updates the ${plural(row.parts, "part")} under this brand.` : undefined}
      formId="garage-part-brand-form"
      submitLabel={row ? "Save Brand" : "Add Brand"}
      pending={pending}
      open={open}
      onClose={onClose}
      onSubmit={handleSubmit((v) => run(() => saveGaragePartBrand(row?.id ?? null, v)))}
    >
      <FormField label="Name" required error={formState.errors.name?.message}>
        {(p) => <Input {...p} {...register("name")} placeholder="Sai Auto Parts" autoComplete="off" />}
      </FormField>
    </FormDialog>
  );
}
