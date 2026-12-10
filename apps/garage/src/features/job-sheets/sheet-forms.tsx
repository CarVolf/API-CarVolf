"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { FormField } from "@/components/forms/form-field";
import { FormDatePicker, FormSelect } from "@/components/forms/fields";
import { useUnsavedChanges } from "@/components/forms/use-unsaved-changes";
import { StatusBadge } from "@/components/carvolf/status-badge";
import { Button } from "@bms-carvolf/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@bms-carvolf/ui/dialog";
import { Input } from "@bms-carvolf/ui/input";
import { Textarea } from "@bms-carvolf/ui/textarea";
import { priorityTag } from "@bms-carvolf/core/config/status";
import { formatDate, formatKm } from "@bms-carvolf/utils/format";
import { addRecommendationToSheet, assignSheet, removeRecommendation, saveInstructions } from "@bms-carvolf/core/features/job-sheets/actions";
import { assignSchema, recommendationSchema, type AssignInput, type RecommendationFormInput } from "@bms-carvolf/core/features/job-sheets/schemas";
import { useSheetAction } from "./sheet-actions";

type Option = { value: string; label: string };

const TIME_OPTIONS: Option[] = Array.from({ length: 27 }, (_, i) => {
  const mins = 8 * 60 + i * 30; // 8:00 AM to 9:00 PM
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return { value: `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`, label: `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}` };
});

/** Engineer, bay (of the job's branch) and expected delivery. */
export function AssignButton({ woId, number, engineers, bays, defaults }: { woId: string; number: string; engineers: Option[]; bays: Option[]; defaults: AssignInput }) {
  const [open, setOpen] = useState(false);
  const { pending, run } = useSheetAction();
  const form = useForm<AssignInput>({ resolver: zodResolver(assignSchema, undefined, { raw: true }) as never, defaultValues: defaults });
  const errors = form.formState.errors;
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => {
          form.reset(defaults);
          setOpen(true);
        }}
      >
        <Pencil />
        Edit
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Assign {number}</DialogTitle>
            <DialogDescription>Bays are the ones at this job&apos;s branch.</DialogDescription>
          </DialogHeader>
          <form
            id="assign-form"
            method="post"
            noValidate
            className="flex flex-col gap-5"
            onSubmit={form.handleSubmit((v) => run(() => assignSheet(woId, v), () => setOpen(false)))}
          >
            <FormField label="Engineer" error={errors.engineerStaffId?.message}>
              {(p) => <FormSelect control={form.control} name="engineerStaffId" options={[{ value: "", label: "Not assigned" }, ...engineers]} {...p} />}
            </FormField>
            <FormField label="Bay" error={errors.bayId?.message} help={bays.length === 0 ? "No bays set up for this branch. Add them in Branches." : undefined}>
              {(p) => <FormSelect control={form.control} name="bayId" options={[{ value: "", label: "No bay" }, ...bays]} disabled={bays.length === 0} {...p} />}
            </FormField>
            <div className="grid grid-cols-2 gap-4">
              <FormField label="Expected Delivery" error={errors.expectedDate?.message}>
                {(p) => <FormDatePicker control={form.control} name="expectedDate" fromYear={2024} {...p} />}
              </FormField>
              <FormField label="Time" error={errors.expectedTime?.message}>
                {(p) => <FormSelect control={form.control} name="expectedTime" options={TIME_OPTIONS} placeholder="6:00 PM" {...p} />}
              </FormField>
            </div>
          </form>
          <DialogFooter>
            <DialogClose asChild><Button variant="ghost">Cancel</Button></DialogClose>
            <Button type="submit" form="assign-form" disabled={pending}>
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Notes tab: instructions for the technician. */
export function InstructionsForm({ woId, value, editable }: { woId: string; value: string; editable: boolean }) {
  const { pending, run } = useSheetAction();
  const form = useForm<{ instructions: string }>({ defaultValues: { instructions: value } });
  // Up to 4,000 characters of notes: worth a prompt before they're lost. Saving resets the form.
  const unsaved = useUnsavedChanges(editable && form.formState.isDirty && !pending);
  if (!editable) {
    return value ? <p className="text-sm whitespace-pre-line text-foreground">{value}</p> : <p className="text-sm text-muted-foreground">No instructions.</p>;
  }
  return (
    <form method="post" noValidate className="flex flex-col gap-3" onSubmit={form.handleSubmit((v) => run(() => saveInstructions(woId, v), () => form.reset(v)))}>
      <FormField label="Instructions" help="Shown to the technician and printed on the job card.">
        {(p) => <Textarea {...p} {...form.register("instructions")} rows={6} maxLength={4000} placeholder="Customer wants old brake pads returned. Call before any extra work." />}
      </FormField>
      <div className="flex justify-end">
        <Button type="submit" disabled={pending || !form.formState.isDirty}>
          Save Instructions
        </Button>
      </div>
      {unsaved.dialog}
    </form>
  );
}

export type RecommendationItem = { id: string; text: string; priority: "low" | "medium" | "high"; dueKm: number | null; dueDate: Date | string | null; author: string | null; resolved: boolean };

const PRIORITY_OPTIONS = (["high", "medium", "low"] as const).map((p) => ({ value: p, label: priorityTag[p].label }));

/** Recommendations tab: work to suggest on a later visit. */
export function Recommendations({ woId, items, editable }: { woId: string; items: RecommendationItem[]; editable: boolean }) {
  const { pending, run } = useSheetAction();
  const empty: RecommendationFormInput = { text: "", priority: "medium", dueKm: "", dueDate: "" };
  const form = useForm<RecommendationFormInput>({ resolver: zodResolver(recommendationSchema, undefined, { raw: true }) as never, defaultValues: empty });
  const errors = form.formState.errors;
  const unsaved = useUnsavedChanges(editable && form.formState.isDirty && !pending);
  // Optional: the form stays closed until someone wants to add one.
  const [adding, setAdding] = useState(false);
  return (
    <div className="flex flex-col gap-4">
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">Optional. Note work the customer should plan for, like tyres due at the next service.</p>
      ) : (
        <ul className="flex flex-col">
          {items.map((r) => {
            const tag = priorityTag[r.priority];
            return (
              <li key={r.id} className="flex items-start gap-3 border-b border-border py-3 first:pt-0">
                <div className="min-w-0 flex-1">
                  <p className="text-sm">{r.text}</p>
                  <p className="text-xs text-muted-foreground">
                    {[r.dueKm != null ? `Due at ${formatKm(r.dueKm)}` : null, r.dueDate ? `Due by ${formatDate(r.dueDate)}` : null, r.author ? `Added by ${r.author}` : null, r.resolved ? "Done on a later visit" : null]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                <StatusBadge tone={tag.color}>{tag.label}</StatusBadge>
                {editable && !r.resolved && (
                  <Button variant="ghost" size="icon-sm" aria-label={`Remove ${r.text}`} disabled={pending} onClick={() => run(() => removeRecommendation(woId, r.id))}>
                    <Trash2 />
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {editable && !adding && (
        <Button variant="outline" size="sm" className="self-start" onClick={() => setAdding(true)}>
          <Plus />
          Add Recommendation
        </Button>
      )}
      {editable && adding && (
        <form
          method="post"
          noValidate
          className="flex flex-col gap-5 rounded-md bg-background p-4"
          onSubmit={form.handleSubmit((v) =>
            run(
              () => addRecommendationToSheet(woId, v),
              () => {
                form.reset(empty);
                setAdding(false);
              },
            ),
          )}
        >
          <FormField label="Recommended Work" required error={errors.text?.message}>
            {(p) => <Input {...p} {...form.register("text")} placeholder="Replace rear tyres (tread at 2 mm)" />}
          </FormField>
          <div className="grid gap-4 sm:grid-cols-3">
            <FormField label="Priority">{(p) => <FormSelect control={form.control} name="priority" options={PRIORITY_OPTIONS} {...p} />}</FormField>
            <FormField label="Due at (km)" error={errors.dueKm?.message}>
              {(p) => <Input {...p} {...form.register("dueKm")} inputMode="numeric" className="tabular-nums" placeholder="50,000" />}
            </FormField>
            <FormField label="Due by" error={errors.dueDate?.message}>
              {(p) => <FormDatePicker control={form.control} name="dueDate" fromYear={2024} {...p} />}
            </FormField>
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                form.reset(empty);
                setAdding(false);
              }}
            >
              Cancel
            </Button>
            <Button type="submit" variant="outline" disabled={pending}>
              Add Recommendation
            </Button>
          </div>
        </form>
      )}
      {unsaved.dialog}
    </div>
  );
}
