"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@bms-carvolf/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@bms-carvolf/ui/dialog";
import { Textarea } from "@bms-carvolf/ui/textarea";
import { FormField } from "@/components/forms/form-field";
import { SelectInput } from "@/components/forms/fields";
import { RWR_REASONS } from "@bms-carvolf/core/config/checklists";
import type { ActionResult } from "@bms-carvolf/core/lib/action";
import { RWR_KEYS, type RwrInput } from "@bms-carvolf/core/features/check-in/schemas";

const REASON_OPTIONS = RWR_KEYS.map((k) => ({ value: k, label: RWR_REASONS[k] }));

/** Return Without Repair: reason + note (required for "Other"). Used by Check-In and Inspections. */
export function RwrDialog({
  open,
  onOpenChange,
  jobNumber,
  onSubmit,
  onDone,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  jobNumber: string;
  onSubmit: (input: RwrInput) => Promise<ActionResult>;
  onDone: () => void;
}) {
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<{ reason?: string; note?: string }>({});
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const next: typeof errors = {};
    if (!reason) next.reason = "Choose a reason.";
    if (reason === "other" && !note.trim()) next.note = "Add a note for the reason.";
    setErrors(next);
    if (next.reason || next.note) return;
    startTransition(async () => {
      const r = await onSubmit({ reason: reason as RwrInput["reason"], note });
      if (!r.ok) {
        setErrors({ reason: r.fieldErrors?.reason?.[0], note: r.fieldErrors?.note?.[0] });
        toast.error(r.message);
        return;
      }
      toast.success(r.message ?? "Marked return without repair.");
      onOpenChange(false);
      onDone();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form method="post" onSubmit={submit} className="flex flex-col gap-5" noValidate>
          <DialogHeader>
            <DialogTitle>Return {jobNumber} without repair?</DialogTitle>
            <DialogDescription>The visit closes and any parts held for it go back to stock. The customer can be checked in again later.</DialogDescription>
          </DialogHeader>
          <FormField label="Reason" required error={errors.reason}>
            {(p) => <SelectInput {...p} value={reason} onChange={setReason} options={REASON_OPTIONS} placeholder="Choose a reason" />}
          </FormField>
          <FormField label="Note" required={reason === "other"} error={errors.note} help="What the customer said, for the follow-up call.">
            {(p) => <Textarea {...p} value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={500} />}
          </FormField>
          <DialogFooter>
            <DialogClose asChild><Button type="button" variant="ghost">Cancel</Button></DialogClose>
            <Button type="submit" variant="destructive" disabled={pending}>
              {pending ? "Saving…" : "Mark RWR"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
