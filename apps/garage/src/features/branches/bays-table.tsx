"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Pencil, Plus, Trash2, Warehouse } from "lucide-react";
import { EmptyState } from "@/components/layout/empty-state";
import { StatusBadge } from "@/components/carvolf/status-badge";
import { Button } from "@bms-carvolf/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@bms-carvolf/ui/dialog";
import { PresenceFor, useKept } from "@bms-carvolf/ui/presence-for";
import { Input } from "@bms-carvolf/ui/input";
import { Switch } from "@bms-carvolf/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@bms-carvolf/ui/table";
import { FormSelect } from "@/components/forms/fields";
import { FormField } from "@/components/forms/form-field";
import { deleteBay, saveBay } from "@bms-carvolf/core/features/branches/actions";
import { BAY_TYPE_OPTIONS } from "./form-options";
import { BAY_TYPE_LABELS, baySchema, type BayInput, type BayType } from "@bms-carvolf/core/features/branches/schemas";
import { activeState } from "@bms-carvolf/core/config/status";

export type BayRow = { id: string; name: string; type: BayType; isActive: boolean; sortOrder: number };

export function BaysTable({ branchId, rows, canEdit }: { branchId: string; rows: BayRow[]; canEdit: boolean }) {
  const router = useRouter();
  const [editing, setEditing] = useState<BayRow | "new" | null>(null);
  const [removing, setRemoving] = useState<BayRow | null>(null);
  const removingShown = useKept(removing); // keeps the name on screen while the dialog fades out
  const [pending, startTransition] = useTransition();
  const nextOrder = rows.reduce((m, r) => Math.max(m, r.sortOrder), 0) + 1;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {rows.filter((r) => r.isActive).length} active of {rows.length} bays. Job cards are assigned to active bays.
        </p>
        {canEdit && (
          <Button variant="outline" onClick={() => setEditing("new")}>
            <Plus />
            Add Bay
          </Button>
        )}
      </div>
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        {rows.length === 0 ? (
          <EmptyState icon={Warehouse} title="No bays yet" description="Add the lifts and flat bays in this branch so job cards can be assigned to them." />
        ) : (
          <Table label="Bays">
            <TableHeader>
              <TableRow>
                <TableHead className="text-right">Order</TableHead>
                <TableHead>Bay</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Status</TableHead>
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
                  <TableCell className="w-16 text-right tabular-nums text-muted-foreground">{r.sortOrder}</TableCell>
                  <TableCell className="text-sm font-medium">{r.name}</TableCell>
                  <TableCell>{BAY_TYPE_LABELS[r.type]}</TableCell>
                  <TableCell>
                    <StatusBadge tone={activeState[r.isActive ? "active" : "inactive"].color}>{activeState[r.isActive ? "active" : "inactive"].label}</StatusBadge>
                  </TableCell>
                  {canEdit && (
                    <TableCell className="py-1.5 text-right whitespace-nowrap">
                      <Button size="icon-sm" variant="ghost" aria-label={`Edit ${r.name}`} onClick={() => setEditing(r)}>
                        <Pencil />
                      </Button>
                      <Button size="icon-sm" variant="ghost" aria-label={`Delete ${r.name}`} onClick={() => setRemoving(r)}>
                        <Trash2 />
                      </Button>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      <PresenceFor value={editing}>{(kept, o) => <BayDialog branchId={branchId} row={kept === "new" ? null : kept} nextOrder={nextOrder} open={o} onClose={() => setEditing(null)} />}</PresenceFor>

      <Dialog open={Boolean(removing)} onOpenChange={(o) => !o && setRemoving(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete bay {removingShown?.name}?</DialogTitle>
            <DialogDescription>Bays already used on work orders can only be marked inactive.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild><Button variant="ghost">Cancel</Button></DialogClose>
            <Button
              variant="destructive"
              disabled={pending}
              onClick={() =>
                removing &&
                startTransition(async () => {
                  const r = await deleteBay(removing.id);
                  if (!r.ok) {
                    toast.error(r.message);
                    return;
                  }
                  toast.success(r.message);
                  setRemoving(null);
                  router.refresh();
                })
              }
            >
              Delete Bay
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function BayDialog({ branchId, row, nextOrder, open, onClose }: { branchId: string; row: BayRow | null; nextOrder: number; open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const form = useForm<BayInput>({
    resolver: zodResolver(baySchema, undefined, { raw: true }) as never,
    defaultValues: row
      ? { name: row.name, type: row.type, isActive: row.isActive, sortOrder: String(row.sortOrder) }
      : { name: "", type: "hydraulic_lift", isActive: true, sortOrder: String(nextOrder) },
  });
  const { register, handleSubmit, setError, control, formState } = form;
  const errors = formState.errors;

  function submit(values: BayInput) {
    startTransition(async () => {
      const result = await saveBay(branchId, row?.id ?? null, values);
      if (!result.ok) {
        for (const [field, messages] of Object.entries(result.fieldErrors ?? {})) setError(field as keyof BayInput, { message: messages[0] });
        toast.error(result.message);
        return;
      }
      toast.success(result.message);
      onClose();
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{row ? "Edit Bay" : "Add Bay"}</DialogTitle>
          <DialogDescription>Bay names are unique within a branch.</DialogDescription>
        </DialogHeader>
        <form id="bay-form" method="post" onSubmit={handleSubmit(submit)} className="flex flex-col gap-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-[1fr_100px]">
            <FormField label="Bay Name" required error={errors.name?.message}>
              {(p) => <Input {...p} {...register("name")} placeholder="Lift 2" />}
            </FormField>
            <FormField label="Order" required error={errors.sortOrder?.message}>
              {(p) => <Input {...p} {...register("sortOrder")} type="number" inputMode="numeric" min={0} max={999} className="tabular-nums" />}
            </FormField>
          </div>
          <FormField label="Type" required error={errors.type?.message}>
            {(p) => <FormSelect {...p} control={control} name="type" options={BAY_TYPE_OPTIONS} />}
          </FormField>
          <Controller
            control={control}
            name="isActive"
            render={({ field }) => (
              <label className="flex items-center justify-between gap-4 text-sm text-foreground">
                <span>
                  Active
                  <span className="block text-xs text-muted-foreground">Inactive bays can&apos;t be assigned to new job cards.</span>
                </span>
                <Switch checked={field.value} onCheckedChange={field.onChange} aria-label="Bay active" />
              </label>
            )}
          />
          {errors.isActive?.message && <p className="text-xs text-destructive">{errors.isActive.message}</p>}
        </form>
        <DialogFooter>
          <DialogClose asChild><Button variant="ghost">Cancel</Button></DialogClose>
          <Button type="submit" form="bay-form" disabled={pending}>
            {pending ? "Saving…" : row ? "Save Bay" : "Add Bay"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
