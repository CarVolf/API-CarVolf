"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@bms-carvolf/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@bms-carvolf/ui/dialog";
import { Input } from "@bms-carvolf/ui/input";
import { FormField } from "@/components/forms/form-field";
import { SelectInput } from "@/components/forms/fields";
import { useUnsavedChanges } from "@/components/forms/use-unsaved-changes";
import { formatDate } from "@bms-carvolf/utils/format";
import { clearAttendance, markAttendance } from "@bms-carvolf/core/features/attendance/actions";
import { timeOptions } from "@bms-carvolf/core/features/attendance/rules";
import { MARK_STATUS_LABELS, MARK_STATUSES, markSchema, type MarkInput } from "@bms-carvolf/core/features/attendance/schemas";
import { LEAVE_TYPE_LABELS, LEAVE_TYPES } from "@bms-carvolf/core/features/attendance/settings";

const STATUS_OPTIONS = MARK_STATUSES.map((s) => ({ value: s, label: MARK_STATUS_LABELS[s] }));
const LEAVE_OPTIONS = LEAVE_TYPES.map((t) => ({ value: t, label: LEAVE_TYPE_LABELS[t] }));
const TIMES = timeOptions(15);

export type MarkTarget = {
  staffId: string;
  name: string;
  day: string;
  /** Something is already recorded for the day. */
  recorded: boolean;
  /** The day came from an approved leave request (cleared by cancelling the request). */
  fromLeave: boolean;
  defaults: Pick<MarkInput, "status" | "checkIn" | "checkOut" | "leaveType" | "note">;
};

/** Mark or correct one person's day. */
export function MarkDayDialog({
  open,
  onOpenChange,
  target,
  canEdit,
  canClear,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  target: MarkTarget;
  canEdit: boolean;
  canClear: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [confirmClear, setConfirmClear] = useState(false);
  const form = useForm<MarkInput>({
    resolver: zodResolver(markSchema, undefined, { raw: true }) as never,
    defaultValues: { staffId: target.staffId, day: target.day, checkIn: "", checkOut: "", leaveType: "", note: "", ...target.defaults },
  });
  const { control, handleSubmit, setError, register, formState } = form;
  const errors = formState.errors;
  const status = useWatch({ control, name: "status" });
  const unsaved = useUnsavedChanges(open && formState.isDirty && !pending);
  const close = unsaved.guardOpenChange(onOpenChange);
  const readOnly = target.recorded && !canEdit;
  const timed = status === "present" || status === "half_day";

  function submit(values: MarkInput) {
    startTransition(async () => {
      const r = await markAttendance(values);
      if (!r.ok) {
        for (const [field, messages] of Object.entries(r.fieldErrors ?? {})) setError(field as keyof MarkInput, { message: messages[0] });
        toast.error(r.message);
        return;
      }
      toast.success(r.message);
      onOpenChange(false);
      router.refresh();
    });
  }

  function clear() {
    startTransition(async () => {
      const r = await clearAttendance(target.staffId, target.day);
      if (!r.ok) {
        toast.error(r.message);
        setConfirmClear(false);
        return;
      }
      toast.success(r.message);
      onOpenChange(false);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Mark Attendance</DialogTitle>
          <DialogDescription>
            {target.name} · {formatDate(target.day)}
          </DialogDescription>
        </DialogHeader>
        <form id="mark-day-form" method="post" onSubmit={handleSubmit(submit)} className="flex flex-col gap-4" noValidate>
          <FormField label="Status" required error={errors.status?.message}>
            {(p) => (
              <Controller control={control} name="status" render={({ field }) => <SelectInput {...p} value={field.value} onChange={field.onChange} options={STATUS_OPTIONS} disabled={readOnly} />} />
            )}
          </FormField>
          {timed && (
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Check In" required error={errors.checkIn?.message}>
                {(p) => (
                  <Controller control={control} name="checkIn" render={({ field }) => <SelectInput {...p} value={field.value} onChange={field.onChange} options={TIMES} placeholder="Time" disabled={readOnly} />} />
                )}
              </FormField>
              <FormField label="Check Out" error={errors.checkOut?.message}>
                {(p) => (
                  <Controller
                    control={control}
                    name="checkOut"
                    render={({ field }) => (
                      <SelectInput {...p} value={field.value} onChange={field.onChange} options={[{ value: "", label: "Not yet" }, ...TIMES]} placeholder="Not yet" disabled={readOnly} />
                    )}
                  />
                )}
              </FormField>
            </div>
          )}
          {status === "leave" && (
            <FormField label="Leave Type" required error={errors.leaveType?.message} help="Counts against the yearly leave balance.">
              {(p) => (
                <Controller control={control} name="leaveType" render={({ field }) => <SelectInput {...p} value={field.value} onChange={field.onChange} options={LEAVE_OPTIONS} disabled={readOnly} />} />
              )}
            </FormField>
          )}
          <FormField label="Note" error={errors.note?.message}>
            {(p) => <Input {...p} {...register("note")} placeholder="Came late: bus strike" disabled={readOnly} />}
          </FormField>
          {readOnly && <p className="text-sm text-muted-foreground">Changing a recorded day needs the attendance edit right.</p>}
          {target.fromLeave && <p className="text-sm text-muted-foreground">This day comes from an approved leave request. Saving here replaces it for this day only.</p>}
        </form>
        <DialogFooter className="gap-2 sm:justify-between">
          {canClear && target.recorded && !target.fromLeave ? (
            confirmClear ? (
              <Button type="button" variant="destructive" onClick={clear} disabled={pending}>
                Confirm Clear
              </Button>
            ) : (
              <Button type="button" variant="ghost" onClick={() => setConfirmClear(true)} disabled={pending}>
                Clear Record
              </Button>
            )
          ) : (
            <span />
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => close(false)}>
              Cancel
            </Button>
            {!readOnly && (
              <Button type="submit" form="mark-day-form" disabled={pending}>
                {pending ? "Saving…" : "Save"}
              </Button>
            )}
          </div>
        </DialogFooter>
        {unsaved.dialog}
      </DialogContent>
    </Dialog>
  );
}
