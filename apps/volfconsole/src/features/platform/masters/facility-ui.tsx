"use client";

import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Sofa } from "lucide-react";
import { columnHelper, DataTable, type Columns } from "@/components/data-table/data-table";
import { FormField } from "@/components/forms/form-field";
import { EmptyState } from "@/components/layout/empty-state";
import { Button } from "@bms-carvolf/ui/button";
import { Input } from "@bms-carvolf/ui/input";
import { Presence } from "@bms-carvolf/ui/presence";
import { PresenceFor } from "@bms-carvolf/ui/presence-for";
import { formatNumber } from "@bms-carvolf/utils/format";
import { deleteFacility, saveFacility } from "@bms-carvolf/core/features/platform/masters/facility-actions";
import type { FacilityRow } from "@bms-carvolf/core/features/platform/masters/facility-queries";
import { facilitySchema, type FacilityInput } from "@bms-carvolf/core/features/platform/masters/schemas";
import { DeleteDialog, FormDialog, RowActions, useEditing, useSave } from "./ui-kit";

function FacilityDialog({ row, open, onClose }: { row: FacilityRow | null; open: boolean; onClose: () => void }) {
  const { register, handleSubmit, formState, setError } = useForm<FacilityInput>({
    resolver: zodResolver(facilitySchema, undefined, { raw: true }) as never,
    defaultValues: { name: row?.name ?? "" },
  });
  const { pending, run } = useSave(setError, onClose);
  return (
    <FormDialog
      title={row ? `Edit ${row.name}` : "Add Facility"}
      description={row && row.branches ? `${formatNumber(row.branches)} ${row.branches === 1 ? "branch lists" : "branches list"} it; a new name carries over to them.` : "Garages tick it on a branch's Facilities tab."}
      formId="facility-form"
      submitLabel={row ? "Save Facility" : "Add Facility"}
      pending={pending}
      open={open}
      onClose={onClose}
      onSubmit={handleSubmit((v) => run(() => saveFacility(row?.id ?? null, v)))}
    >
      <FormField label="Name" required error={formState.errors.name?.message}>
        {(p) => <Input {...p} {...register("name")} placeholder="Waiting Lounge" autoComplete="off" />}
      </FormField>
    </FormDialog>
  );
}

export function AddFacilityButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus />
        Add Facility
      </Button>
      <Presence open={open}>{(o) => <FacilityDialog row={null} open={o} onClose={() => setOpen(false)} />}</Presence>
    </>
  );
}

const col = columnHelper<FacilityRow>();

/** Facility Master table. Row actions only for a Super Admin. */
export function FacilitiesTable({ rows, canEdit }: { rows: FacilityRow[]; canEdit: boolean }) {
  const { editing, setEditing, removing, setRemoving } = useEditing<FacilityRow>();
  const columns = useMemo<Columns<FacilityRow>>(
    () => [
      col.accessor("name", { header: "Facility", cell: ({ row }) => <span className="text-sm font-medium">{row.original.name}</span> }),
      col.accessor("branches", { header: "Branches Offering It", cell: ({ row }) => <span className="tabular-nums text-muted-foreground">{formatNumber(row.original.branches)}</span> }),
      ...(canEdit
        ? [
            col.display({
              id: "actions",
              header: () => <span className="sr-only">Actions</span>,
              cell: ({ row }) => (
                <RowActions
                  label={row.original.name}
                  onEdit={() => setEditing(row.original)}
                  onDelete={() =>
                    setRemoving({
                      id: row.original.id,
                      label: row.original.name,
                      description: row.original.branches
                        ? `It comes off ${formatNumber(row.original.branches)} ${row.original.branches === 1 ? "branch" : "branches"} that list it. This can't be undone.`
                        : "No branch lists it. This can't be undone.",
                    })
                  }
                />
              ),
            }),
          ]
        : []),
    ],
    [canEdit, setEditing, setRemoving],
  );
  return (
    <>
      <DataTable
        columns={columns}
        data={rows}
        getRowId={(r) => r.id}
        caption="Facilities"
        meta={{ branches: { align: "right" }, actions: { className: "w-24" } }}
        empty={<EmptyState icon={Sofa} title="No facilities yet" description="Add the facilities garages can list on their branches, like a waiting lounge or car wash." />}
      />
      <PresenceFor value={editing}>{(row, o) => <FacilityDialog row={row === "new" ? null : row} open={o} onClose={() => setEditing(null)} />}</PresenceFor>
      <DeleteDialog target={removing} noun="facility" description="This can't be undone." onClose={() => setRemoving(null)} action={deleteFacility} />
    </>
  );
}
