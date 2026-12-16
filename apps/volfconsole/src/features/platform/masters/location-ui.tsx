"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { MapPinned, Plus } from "lucide-react";
import { columnHelper, DataTable, type Columns } from "@/components/data-table/data-table";
import { FormCombobox } from "@/components/forms/fields";
import { FormField } from "@/components/forms/form-field";
import { EmptyState } from "@/components/layout/empty-state";
import { StatusBadge } from "@/components/carvolf/status-badge";
import { Button } from "@bms-carvolf/ui/button";
import { Checkbox } from "@bms-carvolf/ui/checkbox";
import { Input } from "@bms-carvolf/ui/input";
import { formatNumber } from "@bms-carvolf/utils/format";
import { deleteCity, deleteState, saveCity, saveState } from "@bms-carvolf/core/features/platform/masters/location-actions";
import type { CityRow, StateRow } from "@bms-carvolf/core/features/platform/masters/location-queries";
import { citySchema, stateSchema, type CityInput, type StateInput } from "@bms-carvolf/core/features/platform/masters/schemas";
import { Presence } from "@bms-carvolf/ui/presence";
import { PresenceFor } from "@bms-carvolf/ui/presence-for";
import { DeleteDialog, FormDialog, RowActions, useEditing, useSave } from "./ui-kit";
import { markerColor } from "@bms-carvolf/core/config/status";
import { ClearFiltersButton } from "@/components/data-table/clear-filters";

type StateOption = { id: string; name: string };

function StateDialog({ row, open, onClose }: { row: StateRow | null; open: boolean; onClose: () => void }) {
  const { register, handleSubmit, control, formState, setError } = useForm<StateInput>({
    resolver: zodResolver(stateSchema, undefined, { raw: true }) as never,
    defaultValues: row ? { name: row.name, code: row.code, gstCode: row.gstCode, isUnionTerritory: row.isUnionTerritory } : { name: "", code: "", gstCode: "", isUnionTerritory: false },
  });
  const e = formState.errors;
  const { pending, run } = useSave(setError, onClose);
  return (
    <FormDialog
      title={row ? `Edit ${row.name}` : "Add State"}
      description={row && row.used > 0 ? "The GST code decides CGST + SGST or IGST on new invoices. Invoices already raised keep their tax." : undefined}
      formId="state-form"
      submitLabel={row ? "Save State" : "Add State"}
      pending={pending}
      open={open}
      onClose={onClose}
      onSubmit={handleSubmit((v) => run(() => saveState(row?.id ?? null, v)))}
    >
      <FormField label="Name" required error={e.name?.message}>
        {(p) => <Input {...p} {...register("name")} placeholder="Rajasthan" autoComplete="off" />}
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="RTO Code" required error={e.code?.message} help="Registration prefix">
          {(p) => <Input {...p} {...register("code")} maxLength={2} placeholder="RJ" className="font-mono uppercase" autoComplete="off" />}
        </FormField>
        <FormField label="GST State Code" required error={e.gstCode?.message} help="First two digits of a GSTIN">
          {(p) => <Input {...p} {...register("gstCode")} inputMode="numeric" maxLength={2} placeholder="08" className="font-mono" autoComplete="off" />}
        </FormField>
      </div>
      <Controller
        control={control}
        name="isUnionTerritory"
        render={({ field }) => (
          <label className="flex items-center gap-2 text-sm text-foreground">
            <Checkbox checked={Boolean(field.value)} onCheckedChange={(v) => field.onChange(Boolean(v))} />
            Union territory
          </label>
        )}
      />
    </FormDialog>
  );
}

function CityDialog({ row, states, defaultStateId, open, onClose }: { row: CityRow | null; states: StateOption[]; defaultStateId?: string; open: boolean; onClose: () => void }) {
  const options = useMemo(() => states.map((s) => ({ value: s.id, label: s.name })), [states]);
  const { register, handleSubmit, control, formState, setError } = useForm<CityInput>({
    resolver: zodResolver(citySchema, undefined, { raw: true }) as never,
    defaultValues: row ? { stateId: row.stateId, name: row.name } : { stateId: defaultStateId ?? "", name: "" },
  });
  const e = formState.errors;
  const { pending, run } = useSave(setError, onClose);
  return (
    <FormDialog
      title={row ? `Edit ${row.name}` : "Add City"}
      formId="city-form"
      submitLabel={row ? "Save City" : "Add City"}
      pending={pending}
      open={open}
      onClose={onClose}
      onSubmit={handleSubmit((v) => run(() => saveCity(row?.id ?? null, v)))}
    >
      <FormField label="State" required error={e.stateId?.message}>
        {(p) => <FormCombobox {...p} control={control} name="stateId" options={options} placeholder="Search states" />}
      </FormField>
      <FormField label="City" required error={e.name?.message}>
        {(p) => <Input {...p} {...register("name")} placeholder="Jaipur" autoComplete="off" />}
      </FormField>
    </FormDialog>
  );
}

export function AddLocationButton({ kind, states, defaultStateId }: { kind: "state" | "city"; states: StateOption[]; defaultStateId?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)} disabled={kind === "city" && states.length === 0}>
        <Plus />
        {kind === "state" ? "Add State" : "Add City"}
      </Button>
      {kind === "state" && <Presence open={open}>{(o) => <StateDialog row={null} open={o} onClose={() => setOpen(false)} />}</Presence>}
      {kind === "city" && <Presence open={open}>{(o) => <CityDialog row={null} states={states} defaultStateId={defaultStateId} open={o} onClose={() => setOpen(false)} />}</Presence>}
    </>
  );
}

const stateCol = columnHelper<StateRow>();
export function StatesTable({ rows, filtered }: { rows: StateRow[]; filtered: boolean }) {
  const { editing, setEditing, removing, setRemoving } = useEditing<StateRow>();
  const columns = useMemo<Columns<StateRow>>(
    () => [
      stateCol.accessor("name", {
        header: "State",
        cell: ({ row }) => (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium">{row.original.name}</span>
            {row.original.isUnionTerritory && <StatusBadge tone={markerColor}>Union Territory</StatusBadge>}
          </div>
        ),
      }),
      stateCol.accessor("code", { header: "RTO Code", cell: ({ row }) => <span className="font-mono">{row.original.code}</span> }),
      stateCol.accessor("gstCode", { header: "GST Code", cell: ({ row }) => <span className="font-mono">{row.original.gstCode}</span> }),
      stateCol.accessor("cities", {
        header: "Cities",
        cell: ({ row }) => (
          <Link href={`/admin/master/locations/cities?state=${row.original.id}`} className="tabular-nums text-primary hover:underline">
            {formatNumber(row.original.cities)}
          </Link>
        ),
      }),
      stateCol.accessor("used", { header: "Used By", cell: ({ row }) => <span className="tabular-nums text-muted-foreground">{formatNumber(row.original.used)}</span> }),
      stateCol.display({
        id: "actions",
        header: () => <span className="sr-only">Actions</span>,
        cell: ({ row }) => (
          <RowActions
            label={row.original.name}
            onEdit={() => setEditing(row.original)}
            onDelete={() =>
              setRemoving(
                row.original.used > 0
                  ? { id: row.original.id, label: row.original.name, blocked: `Garage branches, customers or invoices use it or its cities (${formatNumber(row.original.used)} ${row.original.used === 1 ? "record" : "records"}), so it stays.` }
                  : {
                      id: row.original.id,
                      label: row.original.name,
                      description: row.original.cities
                        ? `Its ${formatNumber(row.original.cities)} ${row.original.cities === 1 ? "city is" : "cities are"} deleted with it. No branch, customer or invoice uses them. This can't be undone.`
                        : "No city or record uses it. This can't be undone.",
                    },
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
        caption="States and union territories"
        meta={{
          name: { sortKey: "name" },
          code: { sortKey: "code" },
          gstCode: { sortKey: "gstCode" },
          cities: { sortKey: "cities", align: "right" },
          used: { align: "right" },
          actions: { className: "w-24" },
        }}
        empty={
          filtered ? (
            <EmptyState icon={MapPinned} title="No states match" description="Try a name, RTO code or GST code." action={<ClearFiltersButton />} />
          ) : (
            <EmptyState icon={MapPinned} title="No states yet" description="Add states with their RTO and GST codes." />
          )
        }
      />
      <PresenceFor value={editing}>{(row, o) => <StateDialog row={row === "new" ? null : row} open={o} onClose={() => setEditing(null)} />}</PresenceFor>
      <DeleteDialog target={removing} noun="state" description="No city or record uses it. This can't be undone." onClose={() => setRemoving(null)} action={deleteState} />
    </>
  );
}

const cityCol = columnHelper<CityRow>();
export function CitiesTable({ rows, filtered, states }: { rows: CityRow[]; filtered: boolean; states: StateOption[] }) {
  const { editing, setEditing, removing, setRemoving } = useEditing<CityRow>();
  const columns = useMemo<Columns<CityRow>>(
    () => [
      cityCol.accessor("name", { header: "City", cell: ({ row }) => <span className="text-sm font-medium">{row.original.name}</span> }),
      cityCol.accessor("stateName", { header: "State" }),
      cityCol.accessor("used", { header: "Used By", cell: ({ row }) => <span className="tabular-nums text-muted-foreground">{formatNumber(row.original.used)}</span> }),
      cityCol.display({
        id: "actions",
        header: () => <span className="sr-only">Actions</span>,
        cell: ({ row }) => (
          <RowActions
            label={row.original.name}
            onEdit={() => setEditing(row.original)}
            onDelete={() =>
              setRemoving(
                row.original.used > 0
                  ? { id: row.original.id, label: row.original.name, blocked: `Garage branches or customers use it (${formatNumber(row.original.used)} ${row.original.used === 1 ? "record" : "records"}), so it stays.` }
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
        caption="Cities"
        meta={{ name: { sortKey: "name" }, stateName: { sortKey: "state" }, used: { sortKey: "used", align: "right" }, actions: { className: "w-24" } }}
        empty={
          filtered ? (
            <EmptyState icon={MapPinned} title="No cities match" description="Try another name, or clear the state filter." action={<ClearFiltersButton />} />
          ) : (
            <EmptyState icon={MapPinned} title="No cities yet" description="Add cities under a state." />
          )
        }
      />
      <PresenceFor value={editing}>{(row, o) => <CityDialog row={row === "new" ? null : row} states={states} open={o} onClose={() => setEditing(null)} />}</PresenceFor>
      <DeleteDialog target={removing} noun="city" description="No branch or customer uses it. This can't be undone." onClose={() => setRemoving(null)} action={deleteCity} />
    </>
  );
}
