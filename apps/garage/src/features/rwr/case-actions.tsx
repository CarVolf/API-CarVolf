"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@bms-carvolf/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@bms-carvolf/ui/dialog";
import { Textarea } from "@bms-carvolf/ui/textarea";
import { FormField } from "@/components/forms/form-field";
import { DatePickerInput, SelectInput } from "@/components/forms/fields";
import { markRwrHandedBack, saveRwrFollowUp } from "@bms-carvolf/core/features/rwr/actions";
import { FOLLOW_UP_LABELS, SETTABLE_FOLLOW_UPS } from "@bms-carvolf/core/features/rwr/schemas";

const OUTCOME_OPTIONS = SETTABLE_FOLLOW_UPS.map((k) => ({ value: k, label: FOLLOW_UP_LABELS[k] }));
const todayIST = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

/** Follow-up outcome, notes and date for one case. */
export function FollowUpForm({
  caseId,
  initial,
}: {
  caseId: string;
  initial: { status: (typeof SETTABLE_FOLLOW_UPS)[number]; notes: string; followUpOn: string };
}) {
  const router = useRouter();
  const [status, setStatus] = useState<string>(initial.status);
  const [notes, setNotes] = useState(initial.notes);
  const [followUpOn, setFollowUpOn] = useState(initial.followUpOn || todayIST());
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const r = await saveRwrFollowUp(caseId, { status: status as (typeof SETTABLE_FOLLOW_UPS)[number], notes, followUpOn });
      if (!r.ok) {
        setErrors({ status: r.fieldErrors?.status?.[0], notes: r.fieldErrors?.notes?.[0], followUpOn: r.fieldErrors?.followUpOn?.[0] });
        toast.error(r.message);
        return;
      }
      setErrors({});
      toast.success(r.message);
      router.refresh();
    });
  }

  return (
    <form method="post" onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Outcome" required error={errors.status}>
          {(p) => <SelectInput {...p} value={status} onChange={setStatus} options={OUTCOME_OPTIONS} />}
        </FormField>
        <FormField label="Follow-up Date" error={errors.followUpOn}>
          {(p) => <DatePickerInput {...p} value={followUpOn} onChange={setFollowUpOn} />}
        </FormField>
      </div>
      <FormField label="Notes" error={errors.notes} help="What the customer said and when to call again.">
        {(p) => <Textarea {...p} value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} maxLength={1000} />}
      </FormField>
      <div>
        <Button type="submit" variant="outline" disabled={pending}>
          {pending ? "Saving…" : "Save Follow-up"}
        </Button>
      </div>
    </form>
  );
}

/** Mark Handed Back, behind a confirmation naming the job. */
export function HandOverButton({ caseId, jobNumber }: { caseId: string; jobNumber: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  function confirm() {
    startTransition(async () => {
      const r = await markRwrHandedBack(caseId);
      if (!r.ok) {
        toast.error(r.message);
        return;
      }
      toast.success(r.message);
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <>
      <Button onClick={() => setOpen(true)}>Mark Handed Back</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hand back {jobNumber}?</DialogTitle>
            <DialogDescription>Confirm the vehicle has left with the customer, unrepaired. The visit closes; follow-up stays open.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild><Button type="button" variant="ghost">Cancel</Button></DialogClose>
            <Button onClick={confirm} disabled={pending}>
              {pending ? "Saving…" : "Mark Handed Back"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
