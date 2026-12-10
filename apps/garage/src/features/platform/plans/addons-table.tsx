"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { PackagePlus, Pencil, Plus, Trash2 } from "lucide-react";
import { EmptyState } from "@/components/layout/empty-state";
import { StatusBadge } from "@/components/carvolf/status-badge";
import { Button } from "@bms-carvolf/ui/button";
import { Checkbox } from "@bms-carvolf/ui/checkbox";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@bms-carvolf/ui/dialog";
import { PresenceFor, useKept } from "@bms-carvolf/ui/presence-for";
import { Input } from "@bms-carvolf/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@bms-carvolf/ui/table";
import { FormSelect } from "@/components/forms/fields";
import { FormField } from "@/components/forms/form-field";
import { formatINR, formatNumber } from "@bms-carvolf/utils/format";
import { deleteAddonAction, saveAddonAction } from "@bms-carvolf/core/features/platform/plans/actions";
import { ADDON_UNIT_LABELS, ADDON_UNITS, addonSchema, paiseToInput, type AddonInput } from "@bms-carvolf/core/features/platform/plans/schemas";
import { activeState } from "@bms-carvolf/core/config/status";

export type AddonItem = { id: string; code: string; name: string; unit: string; price: number; isActive: boolean; garages: number };

const UNIT_OPTIONS = ADDON_UNITS.map((u) => ({ value: u.value, label: u.label }));

export function AddonsTable({ rows, canEdit }: { rows: AddonItem[]; canEdit: boolean }) {
  const [editing, setEditing] = useState<AddonItem | "new" | null>(null);
  const [removing, setRemoving] = useState<AddonItem | null>(null);
  const removingShown = useKept(removing); // keeps the name on screen while the dialog fades out
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  return (
    <div className="flex flex-col gap-3">
      {canEdit && (
        <div className="flex justify-end">
          <Button variant="outline" onClick={() => setEditing("new")}>
            <Plus />
            Add Add-on
          </Button>
        </div>
      )}
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        {rows.length === 0 ? (
          <EmptyState icon={PackagePlus} title="No add-ons yet" description="Add extras garages can buy on top of a plan, such as an extra branch or WhatsApp Business." />
        ) : (
          <Table label="Add-ons">
            <TableHeader>
              <TableRow>
                <TableHead>Add-on</TableHead>
                <TableHead>Unit</TableHead>
                <TableHead className="text-right">Price</TableHead>
                <TableHead className="text-right">Garages Using</TableHead>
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
                  <TableCell>
                    {r.name}
                    <span className="block font-mono text-xs text-muted-foreground">{r.code}</span>
                  </TableCell>
                  <TableCell>{ADDON_UNIT_LABELS[r.unit] ?? r.unit}</TableCell>
                  <TableCell className="text-right tabular-nums whitespace-nowrap">{formatINR(r.price / 100)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatNumber(r.garages)}</TableCell>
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

      <PresenceFor value={editing}>{(kept, o) => <AddonDialog row={kept === "new" ? null : kept} open={o} onClose={() => setEditing(null)} />}</PresenceFor>

      <Dialog open={Boolean(removing)} onOpenChange={(o) => !o && setRemoving(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete add-on {removingShown?.name}?</DialogTitle>
            <DialogDescription>
              {removingShown && removingShown.garages > 0 ? "Garages have bought this add-on, so it can only be marked inactive." : "It disappears from the catalogue. This can't be undone."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild><Button variant="ghost">Cancel</Button></DialogClose>
            <Button
              variant="destructive"
              disabled={pending || Boolean(removing && removing.garages > 0)}
              onClick={() =>
                removing &&
                startTransition(async () => {
                  const r = await deleteAddonAction(removing.id);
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
              Delete Add-on
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function AddonDialog({ row, open, onClose }: { row: AddonItem | null; open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const form = useForm<AddonInput>({
    resolver: zodResolver(addonSchema, undefined, { raw: true }) as never,
    defaultValues: row
      ? { code: row.code, name: row.name, unit: row.unit, price: paiseToInput(row.price), isActive: row.isActive }
      : { code: "", name: "", unit: "month", price: "", isActive: true },
  });
  const { register, handleSubmit, setError, control, formState } = form;
  const errors = formState.errors;

  function submit(values: AddonInput) {
    startTransition(async () => {
      const r = await saveAddonAction(row?.id ?? null, values);
      if (!r.ok) {
        for (const [field, messages] of Object.entries(r.fieldErrors ?? {})) setError(field as keyof AddonInput, { message: messages[0] });
        toast.error(r.message);
        return;
      }
      toast.success(r.message);
      onClose();
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{row ? `Edit ${row.name}` : "Add Add-on"}</DialogTitle>
          <DialogDescription>Price in rupees, before GST.</DialogDescription>
        </DialogHeader>
        <form id="addon-form" method="post" onSubmit={handleSubmit(submit)} className="flex flex-col gap-4" noValidate>
          <FormField label="Name" required error={errors.name?.message}>
            {(p) => <Input {...p} {...register("name")} placeholder="Extra Branch" />}
          </FormField>
          <FormField label="Code" required error={errors.code?.message} help={row && row.garages > 0 ? "Locked: garages have bought this add-on." : undefined}>
            {(p) => <Input {...p} {...register("code")} className="font-mono" placeholder="extra_branch" readOnly={Boolean(row && row.garages > 0)} />}
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Unit" required error={errors.unit?.message}>
              {(p) => <FormSelect {...p} control={control} name="unit" options={UNIT_OPTIONS} />}
            </FormField>
            <FormField label="Price (₹)" required error={errors.price?.message}>
              {(p) => <Input {...p} {...register("price")} inputMode="decimal" className="tabular-nums" placeholder="999" />}
            </FormField>
          </div>
          <Controller
            control={control}
            name="isActive"
            render={({ field }) => (
              <label className="flex items-center gap-2 text-sm text-foreground">
                <Checkbox checked={Boolean(field.value)} onCheckedChange={(v) => field.onChange(Boolean(v))} />
                Active: garages can buy it
              </label>
            )}
          />
        </form>
        <DialogFooter>
          <DialogClose asChild><Button variant="ghost">Cancel</Button></DialogClose>
          <Button type="submit" form="addon-form" disabled={pending}>
            {pending ? "Saving…" : row ? "Save Add-on" : "Add Add-on"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
