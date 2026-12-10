"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Car, Plus } from "lucide-react";
import { columnHelper, DataTable, type Columns } from "@/components/data-table/data-table";
import { FormCombobox, FormSelect } from "@/components/forms/fields";
import { FormField } from "@/components/forms/form-field";
import { EmptyState } from "@/components/layout/empty-state";
import { StatusBadge } from "@/components/carvolf/status-badge";
import { Button } from "@bms-carvolf/ui/button";
import { Input } from "@bms-carvolf/ui/input";
import { formatNumber } from "@bms-carvolf/utils/format";
import { deleteMake, deleteModel, deleteVariant, saveMake, saveModel, saveVariant } from "@bms-carvolf/core/features/platform/masters/vehicle-actions";
import type { MakeRow, ModelRow, VariantRow, VehicleMasterPickers } from "@bms-carvolf/core/features/platform/masters/vehicle-queries";
import { optionChoices } from "@bms-carvolf/core/features/vehicles/options";
import { BODY_TYPES, bodyTypeLabel, makeSchema, MASTER_STATUSES, modelSchema, variantSchema, type MakeInput, type ModelInput, type VariantInput } from "@bms-carvolf/core/features/platform/masters/schemas";
import { Presence } from "@bms-carvolf/ui/presence";
import { PresenceFor } from "@bms-carvolf/ui/presence-for";
import { DeleteDialog, FormDialog, RowActions, useEditing, useSave, type RemoveTarget } from "./ui-kit";
import { masterStatus } from "@bms-carvolf/core/config/status";
import { ClearFiltersButton } from "@/components/data-table/clear-filters";

const STATUS_OPTIONS = MASTER_STATUSES.map((s) => ({ value: s, label: masterStatus[s].label }));
const BODY_OPTIONS = [{ value: "", label: "Not specified" }, ...BODY_TYPES.map((b) => ({ value: b, label: bodyTypeLabel(b) }))];

const StatusTag = ({ status }: { status: keyof typeof masterStatus }) => <StatusBadge tone={masterStatus[status].color}>{masterStatus[status].label}</StatusBadge>;
const Count = ({ n, href }: { n: number; href?: string }) =>
  href && n > 0 ? (
    <Link href={href} className="tabular-nums text-primary hover:underline">
      {formatNumber(n)}
    </Link>
  ) : (
    <span className="tabular-nums text-muted-foreground">{formatNumber(n)}</span>
  );

// ---------- Dialogs ----------

function MakeDialog({ row, pickers, open, onClose }: { row: MakeRow | null; pickers: VehicleMasterPickers; open: boolean; onClose: () => void }) {
  const segmentOptions = useMemo(() => optionChoices(pickers.segments, row?.segment), [pickers.segments, row?.segment]);
  const form = useForm<MakeInput>({
    resolver: zodResolver(makeSchema, undefined, { raw: true }) as never,
    defaultValues: row ? { name: row.name, segment: row.segment, country: row.country ?? "", status: row.status } : { name: "", segment: pickers.segments.find((o) => o.active)?.code ?? "", country: "", status: "active" },
  });
  const { register, handleSubmit, control, formState, setError } = form;
  const e = formState.errors;
  const { pending, run } = useSave(setError, onClose);
  return (
    <FormDialog
      title={row ? `Edit ${row.name}` : "Add Manufacturer"}
      formId="make-form"
      submitLabel={row ? "Save Manufacturer" : "Add Manufacturer"}
      pending={pending}
      open={open}
      onClose={onClose}
      onSubmit={handleSubmit((v) => run(() => saveMake(row?.id ?? null, v)))}
    >
      <FormField label="Name" required error={e.name?.message}>
        {(p) => <Input {...p} {...register("name")} placeholder="Maruti Suzuki" autoComplete="off" />}
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Segment" required error={e.segment?.message}>
          {(p) => <FormSelect {...p} control={control} name="segment" options={segmentOptions} />}
        </FormField>
        <FormField label="Country" error={e.country?.message}>
          {(p) => <Input {...p} {...register("country")} placeholder="India" autoComplete="off" />}
        </FormField>
      </div>
      <FormField label="Status" required error={e.status?.message} help="Inactive makes are hidden from the garage vehicle form.">
        {(p) => <FormSelect {...p} control={control} name="status" options={STATUS_OPTIONS} />}
      </FormField>
    </FormDialog>
  );
}

function ModelDialog({ row, pickers, defaultMakeId, open, onClose }: { row: ModelRow | null; pickers: VehicleMasterPickers; defaultMakeId?: string; open: boolean; onClose: () => void }) {
  const makeOptions = useMemo(() => pickers.makes.map((m) => ({ value: m.id, label: m.name })), [pickers.makes]);
  const form = useForm<ModelInput>({
    resolver: zodResolver(modelSchema, undefined, { raw: true }) as never,
    defaultValues: row
      ? { makeId: row.makeId, name: row.name, bodyType: row.bodyType ?? "", launchYear: row.launchYear ? String(row.launchYear) : "", status: row.status }
      : { makeId: defaultMakeId ?? "", name: "", bodyType: "", launchYear: "", status: "active" },
  });
  const { register, handleSubmit, control, formState, setError } = form;
  const e = formState.errors;
  const { pending, run } = useSave(setError, onClose);
  return (
    <FormDialog
      title={row ? `Edit ${row.makeName} ${row.name}` : "Add Model"}
      formId="model-form"
      submitLabel={row ? "Save Model" : "Add Model"}
      pending={pending}
      open={open}
      onClose={onClose}
      onSubmit={handleSubmit((v) => run(() => saveModel(row?.id ?? null, v)))}
    >
      <FormField label="Manufacturer" required error={e.makeId?.message}>
        {(p) => <FormCombobox {...p} control={control} name="makeId" options={makeOptions} placeholder="Search manufacturers" />}
      </FormField>
      <FormField label="Model Name" required error={e.name?.message}>
        {(p) => <Input {...p} {...register("name")} placeholder="Swift" autoComplete="off" />}
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Body Type" error={e.bodyType?.message}>
          {(p) => <FormSelect {...p} control={control} name="bodyType" options={BODY_OPTIONS} />}
        </FormField>
        <FormField label="Launch Year" error={e.launchYear?.message}>
          {(p) => <Input {...p} {...register("launchYear")} inputMode="numeric" maxLength={4} placeholder="2024" className="tabular-nums" />}
        </FormField>
      </div>
      <FormField label="Status" required error={e.status?.message}>
        {(p) => <FormSelect {...p} control={control} name="status" options={STATUS_OPTIONS} />}
      </FormField>
    </FormDialog>
  );
}

function VariantDialog({ row, pickers, defaultModelId, open, onClose }: { row: VariantRow | null; pickers: VehicleMasterPickers; defaultModelId?: string; open: boolean; onClose: () => void }) {
  const modelOptions = useMemo(() => pickers.models.map((m) => ({ value: m.id, label: `${m.makeName} ${m.name}` })), [pickers.models]);
  const fuelOptions = useMemo(() => optionChoices(pickers.fuels, row?.fuel), [pickers.fuels, row?.fuel]);
  const txOptions = useMemo(() => optionChoices(pickers.transmissions, row?.transmission), [pickers.transmissions, row?.transmission]);
  const form = useForm<VariantInput>({
    resolver: zodResolver(variantSchema, undefined, { raw: true }) as never,
    defaultValues: row
      ? { modelId: row.modelId, name: row.name, fuel: row.fuel, transmission: row.transmission, engineCc: row.engineCc ? String(row.engineCc) : "", status: row.status }
      : { modelId: defaultModelId ?? "", name: "", fuel: pickers.fuels.find((o) => o.active)?.code ?? "", transmission: pickers.transmissions.find((o) => o.active)?.code ?? "", engineCc: "", status: "active" },
  });
  const { register, handleSubmit, control, formState, setError } = form;
  const e = formState.errors;
  const { pending, run } = useSave(setError, onClose);
  return (
    <FormDialog
      title={row ? `Edit ${row.makeName} ${row.modelName} ${row.name}` : "Add Variant"}
      formId="variant-form"
      submitLabel={row ? "Save Variant" : "Add Variant"}
      pending={pending}
      open={open}
      onClose={onClose}
      onSubmit={handleSubmit((v) => run(() => saveVariant(row?.id ?? null, v)))}
    >
      <FormField label="Model" required error={e.modelId?.message}>
        {(p) => <FormCombobox {...p} control={control} name="modelId" options={modelOptions} placeholder="Search models" />}
      </FormField>
      <FormField label="Variant Name" required error={e.name?.message}>
        {(p) => <Input {...p} {...register("name")} placeholder="VXi AMT" autoComplete="off" />}
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Fuel" required error={e.fuel?.message}>
          {(p) => <FormSelect {...p} control={control} name="fuel" options={fuelOptions} />}
        </FormField>
        <FormField label="Transmission" required error={e.transmission?.message}>
          {(p) => <FormSelect {...p} control={control} name="transmission" options={txOptions} />}
        </FormField>
        <FormField label="Engine (cc)" error={e.engineCc?.message}>
          {(p) => <Input {...p} {...register("engineCc")} inputMode="numeric" maxLength={5} placeholder="1197" className="tabular-nums" />}
        </FormField>
        <FormField label="Status" required error={e.status?.message}>
          {(p) => <FormSelect {...p} control={control} name="status" options={STATUS_OPTIONS} />}
        </FormField>
      </div>
    </FormDialog>
  );
}

// ---------- Header buttons ----------

export function AddVehicleMasterButton({
  kind,
  pickers,
  defaultParentId,
}: {
  kind: "make" | "model" | "variant";
  pickers: VehicleMasterPickers;
  defaultParentId?: string;
}) {
  const [open, setOpen] = useState(false);
  const label = { make: "Add Manufacturer", model: "Add Model", variant: "Add Variant" }[kind];
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus />
        {label}
      </Button>
      {kind === "make" && <Presence open={open}>{(o) => <MakeDialog row={null} pickers={pickers} open={o} onClose={() => setOpen(false)} />}</Presence>}
      {kind === "model" && <Presence open={open}>{(o) => <ModelDialog row={null} pickers={pickers} defaultMakeId={defaultParentId} open={o} onClose={() => setOpen(false)} />}</Presence>}
      {kind === "variant" && <Presence open={open}>{(o) => <VariantDialog row={null} pickers={pickers} defaultModelId={defaultParentId} open={o} onClose={() => setOpen(false)} />}</Presence>}
    </>
  );
}

// ---------- Tables ----------

const makeCol = columnHelper<MakeRow>();
const counted = (n: number, one: string, many = `${one}s`) => `${formatNumber(n)} ${n === 1 ? one : many}`;

/** Delete on a manufacturer: its models and variants go with it unless garage vehicles use them. */
function makeRemoval(r: MakeRow): RemoveTarget {
  const label = r.name;
  if (r.vehicles > 0) return { id: r.id, label, blocked: `${counted(r.vehicles, "vehicle")} across garages use its models. Set it to Inactive instead; it then stops appearing for new vehicles.` };
  const under = [r.models && counted(r.models, "model"), r.variants && counted(r.variants, "variant")].filter(Boolean).join(" and ");
  return { id: r.id, label, description: under ? `Its ${under} are deleted with it. No garage vehicle uses them. This can't be undone.` : "It has no models, so nothing else changes. This can't be undone." };
}

/** Delete on a model: its variants go with it unless garage vehicles or part fits use it. */
function modelRemoval(r: ModelRow): RemoveTarget {
  const label = `${r.makeName} ${r.name}`;
  if (r.vehicles > 0) return { id: r.id, label, blocked: `${counted(r.vehicles, "vehicle")} across garages use its variants. Set it to Inactive instead.` };
  if (r.parts > 0) return { id: r.id, label, blocked: `Garages list it as a fit for ${counted(r.parts, "part")}. Set it to Inactive instead.` };
  return { id: r.id, label, description: r.variants ? `Its ${counted(r.variants, "variant")} are deleted with it. No garage vehicle uses them. This can't be undone.` : "It has no variants and no part fits, so nothing else changes. This can't be undone." };
}

export function MakesTable({ rows, filtered, pickers }: { rows: MakeRow[]; filtered: boolean; pickers: VehicleMasterPickers }) {
  const { editing, setEditing, removing, setRemoving } = useEditing<MakeRow>();
  const columns = useMemo<Columns<MakeRow>>(
    () => [
      makeCol.accessor("name", { header: "Manufacturer", cell: ({ row }) => <span className="text-sm font-medium">{row.original.name}</span> }),
      makeCol.accessor("segment", { header: "Segment", cell: ({ row }) => row.original.segmentName }),
      makeCol.accessor("country", { header: "Country", cell: ({ row }) => row.original.country ?? "—" }),
      makeCol.accessor("models", { header: "Models", cell: ({ row }) => <Count n={row.original.models} href={`/admin/master/vehicles/models?make=${row.original.id}`} /> }),
      makeCol.accessor("variants", { header: "Variants", cell: ({ row }) => <Count n={row.original.variants} href={`/admin/master/vehicles/variants?make=${row.original.id}`} /> }),
      makeCol.accessor("vehicles", { header: "Vehicles", cell: ({ row }) => <Count n={row.original.vehicles} /> }),
      makeCol.accessor("status", { header: "Status", cell: ({ row }) => <StatusTag status={row.original.status} /> }),
      makeCol.display({
        id: "actions",
        header: () => <span className="sr-only">Actions</span>,
        cell: ({ row }) => (
          <RowActions
            label={row.original.name}
            onEdit={() => setEditing(row.original)}
            onDelete={() => setRemoving(makeRemoval(row.original))}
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
        caption="Manufacturers"
        meta={{
          name: { sortKey: "name" },
          models: { sortKey: "models", align: "right" },
          variants: { align: "right" },
          vehicles: { sortKey: "vehicles", align: "right" },
          status: { sortKey: "status" },
          actions: { className: "w-24" },
        }}
        empty={
          filtered ? (
            <EmptyState icon={Car} title="No manufacturers match" description="Try another name or country, or clear the filters." action={<ClearFiltersButton />} />
          ) : (
            <EmptyState icon={Car} title="No manufacturers yet" description="Add the first manufacturer, then its models and variants." />
          )
        }
      />
      <PresenceFor value={editing}>{(row, o) => <MakeDialog row={row === "new" ? null : row} pickers={pickers} open={o} onClose={() => setEditing(null)} />}</PresenceFor>
      <DeleteDialog
        target={removing}
        noun="manufacturer"
        description="It has no models, so nothing else changes. This can't be undone."
        onClose={() => setRemoving(null)}
        action={deleteMake}
      />
    </>
  );
}

const modelCol = columnHelper<ModelRow>();
export function ModelsTable({ rows, filtered, pickers }: { rows: ModelRow[]; filtered: boolean; pickers: VehicleMasterPickers }) {
  const { editing, setEditing, removing, setRemoving } = useEditing<ModelRow>();
  const columns = useMemo<Columns<ModelRow>>(
    () => [
      modelCol.accessor("name", {
        header: "Model",
        cell: ({ row }) => (
          <div>
            <div className="text-sm font-medium">{row.original.name}</div>
            <div className="text-xs text-muted-foreground">{row.original.makeName}</div>
          </div>
        ),
      }),
      modelCol.accessor("bodyType", { header: "Body Type", cell: ({ row }) => bodyTypeLabel(row.original.bodyType) }),
      modelCol.accessor("launchYear", { header: "Launched", cell: ({ row }) => <span className="tabular-nums">{row.original.launchYear ?? "—"}</span> }),
      modelCol.accessor("variants", { header: "Variants", cell: ({ row }) => <Count n={row.original.variants} href={`/admin/master/vehicles/variants?model=${row.original.id}`} /> }),
      modelCol.accessor("vehicles", { header: "Vehicles", cell: ({ row }) => <Count n={row.original.vehicles} /> }),
      modelCol.accessor("status", { header: "Status", cell: ({ row }) => <StatusTag status={row.original.status} /> }),
      modelCol.display({
        id: "actions",
        header: () => <span className="sr-only">Actions</span>,
        cell: ({ row }) => (
          <RowActions
            label={`${row.original.makeName} ${row.original.name}`}
            onEdit={() => setEditing(row.original)}
            onDelete={() => setRemoving(modelRemoval(row.original))}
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
        caption="Models"
        meta={{
          name: { sortKey: "name" },
          variants: { sortKey: "variants", align: "right" },
          vehicles: { sortKey: "vehicles", align: "right" },
          status: { sortKey: "status" },
          actions: { className: "w-24" },
        }}
        empty={
          filtered ? (
            <EmptyState icon={Car} title="No models match" description="Try another name, or clear the filters." action={<ClearFiltersButton />} />
          ) : (
            <EmptyState icon={Car} title="No models yet" description="Add a model under one of the manufacturers." />
          )
        }
      />
      <PresenceFor value={editing}>{(row, o) => <ModelDialog row={row === "new" ? null : row} pickers={pickers} open={o} onClose={() => setEditing(null)} />}</PresenceFor>
      <DeleteDialog
        target={removing}
        noun="model"
        description="It has no variants and no part fits, so nothing else changes. This can't be undone."
        onClose={() => setRemoving(null)}
        action={deleteModel}
      />
    </>
  );
}

const variantCol = columnHelper<VariantRow>();
export function VariantsTable({ rows, filtered, pickers }: { rows: VariantRow[]; filtered: boolean; pickers: VehicleMasterPickers }) {
  const { editing, setEditing, removing, setRemoving } = useEditing<VariantRow>();
  const columns = useMemo<Columns<VariantRow>>(
    () => [
      variantCol.accessor("name", {
        header: "Variant",
        cell: ({ row }) => (
          <div>
            <div className="text-sm font-medium">{row.original.name}</div>
            <div className="text-xs text-muted-foreground">
              {row.original.makeName} {row.original.modelName}
            </div>
          </div>
        ),
      }),
      variantCol.accessor("fuel", { header: "Fuel", cell: ({ row }) => row.original.fuelName }),
      variantCol.accessor("transmission", { header: "Transmission", cell: ({ row }) => row.original.transmissionName }),
      variantCol.accessor("engineCc", { header: "Engine", cell: ({ row }) => (row.original.engineCc ? `${formatNumber(row.original.engineCc)} cc` : "—") }),
      variantCol.accessor("vehicles", { header: "Vehicles", cell: ({ row }) => <Count n={row.original.vehicles} /> }),
      variantCol.accessor("status", { header: "Status", cell: ({ row }) => <StatusTag status={row.original.status} /> }),
      variantCol.display({
        id: "actions",
        header: () => <span className="sr-only">Actions</span>,
        cell: ({ row }) => {
          const label = `${row.original.modelName} ${row.original.name}`;
          return (
            <RowActions
              label={label}
              onEdit={() => setEditing(row.original)}
              onDelete={() =>
                setRemoving(
                  row.original.vehicles > 0
                    ? { id: row.original.id, label, blocked: `${counted(row.original.vehicles, "vehicle")} across garages use it. Set it to Inactive instead.` }
                    : { id: row.original.id, label },
                )
              }
            />
          );
        },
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
        caption="Variants"
        meta={{
          name: { sortKey: "name" },
          fuel: { sortKey: "fuel" },
          engineCc: { align: "right" },
          vehicles: { sortKey: "vehicles", align: "right" },
          status: { sortKey: "status" },
          actions: { className: "w-24" },
        }}
        empty={
          filtered ? (
            <EmptyState icon={Car} title="No variants match" description="Try another name, or clear the filters." action={<ClearFiltersButton />} />
          ) : (
            <EmptyState icon={Car} title="No variants yet" description="Add a variant under one of the models." />
          )
        }
      />
      <PresenceFor value={editing}>{(row, o) => <VariantDialog row={row === "new" ? null : row} pickers={pickers} open={o} onClose={() => setEditing(null)} />}</PresenceFor>
      <DeleteDialog
        target={removing}
        noun="variant"
        description="No vehicle uses it, so nothing else changes. This can't be undone."
        onClose={() => setRemoving(null)}
        action={deleteVariant}
      />
    </>
  );
}
