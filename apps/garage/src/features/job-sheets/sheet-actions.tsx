"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { CheckCheck, Pause, Play, Printer, RotateCcw, Undo2 } from "lucide-react";
import { FormField } from "@/components/forms/form-field";
import { FormSelect } from "@/components/forms/fields";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { RWR_REASONS } from "@/config/checklists";
import type { ActionResult } from "@/lib/action";
import { markCompletedWithoutQc, markWorkComplete, pauseWork, reopenSheet, resumeWork, returnWithoutRepairFromSheet, startWork } from "./actions";
import { reasonSchema, rwrSchema, type ReasonInput, type RwrInput, type WoStatus } from "./schemas";
import { Presence } from "@/components/ui/presence";
import { NEW_TAB } from "@/lib/new-tab";
import { useNextStep } from "@/features/jobs/use-next-step";

const RWR_OPTIONS = Object.entries(RWR_REASONS).map(([value, label]) => ({ value, label }));


/** Toast the result and refresh the page, or with `next` open the visit's next step. */
export function useSheetAction() {
  const router = useRouter();
  const goNext = useNextStep();
  const [pending, startTransition] = useTransition();
  function run(action: () => Promise<ActionResult<unknown>>, onDone?: () => void, next?: { workOrderId: string }) {
    startTransition(async () => {
      const r = await action();
      if (!r.ok) {
        toast.error(r.message);
        return;
      }
      if (r.message) toast.success(r.message);
      onDone?.();
      if (next) await goNext(next);
      else router.refresh();
    });
  }
  return { pending, run };
}

/**
 * Header actions by state: Print · RWR · Pause/Resume · Reopen (completed, settings right) ·
 * Start Work or Work Complete (primary); Mark Completed for a sheet left waiting for QC after
 * the garage switched QC off.
 */
export function SheetActions({
  woId,
  number,
  status,
  isLocked,
  openTasks,
  pendingParts,
  qc,
  can,
}: {
  woId: string;
  number: string;
  status: WoStatus;
  isLocked: boolean;
  openTasks: number;
  pendingParts: number;
  /** The garage has Quality Control switched on: Work Complete sends the sheet to QC. */
  qc: boolean;
  can: { edit: boolean; reopen: boolean; rwr: boolean };
}) {
  const { pending, run } = useSheetAction();
  const [completeOpen, setCompleteOpen] = useState(false);
  const [finishOpen, setFinishOpen] = useState(false);
  const [rwrOpen, setRwrOpen] = useState(false);
  const [reopenOpen, setReopenOpen] = useState(false);
  const open = !isLocked && ["received", "in_progress", "awaiting_parts", "paused"].includes(status);
  const rwrAllowed = can.rwr && ["received", "in_progress", "awaiting_parts", "paused", "awaiting_qc", "completed"].includes(status);
  const blocked = pendingParts > 0 ? `${pendingParts} ${pendingParts === 1 ? "part is" : "parts are"} pending.` : openTasks > 0 ? `${openTasks} requested service ${openTasks === 1 ? "item is" : "items are"} not done.` : null;

  return (
    <>
      <Button variant="outline" asChild><Link href={`/job-sheets/${woId}/print`} {...NEW_TAB}><Printer />Print</Link></Button>
      {rwrAllowed && (
        <Button variant="outline" onClick={() => setRwrOpen(true)}>
          <Undo2 />
          RWR
        </Button>
      )}
      {can.edit && (status === "in_progress" || status === "awaiting_parts") && (
        <Button variant="outline" disabled={pending} onClick={() => run(() => pauseWork(woId))}>
          <Pause />
          Pause
        </Button>
      )}
      {can.edit && status === "paused" && (
        <Button variant="outline" disabled={pending} onClick={() => run(() => resumeWork(woId))}>
          <Play />
          Resume
        </Button>
      )}
      {can.reopen && status === "completed" && (
        <Button variant="outline" onClick={() => setReopenOpen(true)}>
          <RotateCcw />
          Reopen
        </Button>
      )}
      {can.edit && status === "received" && (
        <Button disabled={pending} onClick={() => run(() => startWork(woId))}>
          <Play />
          Start Work
        </Button>
      )}
      {can.edit && open && status !== "received" && (
        <Button disabled={pending || status === "paused"} onClick={() => setCompleteOpen(true)}>
          <CheckCheck />
          Work Complete
        </Button>
      )}
      {can.edit && !qc && status === "awaiting_qc" && (
        <Button disabled={pending} onClick={() => setFinishOpen(true)}>
          <CheckCheck />
          Mark Completed
        </Button>
      )}

      <Dialog open={completeOpen} onOpenChange={setCompleteOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{blocked ? `${number} isn't ready to complete` : qc ? `Send ${number} to QC?` : `Complete ${number}?`}</DialogTitle>
            <DialogDescription>
              {blocked
                ? `${blocked} Tick off or skip every requested service item and wait for pending parts before marking work complete.`
                : qc
                  ? "Reserved parts are issued from stock and the Job Card waits for the QC inspector. Services and parts can't be changed after this."
                  : "Reserved parts are issued from stock, the Job Card is completed and locked, and its invoice is drafted. Services and parts can't be changed after this."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild><Button variant="ghost">{blocked ? "Close" : "Not Yet"}</Button></DialogClose>
            {!blocked && (
              <Button disabled={pending} onClick={() => run(() => markWorkComplete(woId), () => setCompleteOpen(false), { workOrderId: woId })}>
                Work Complete
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={finishOpen} onOpenChange={setFinishOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{`Complete ${number} without QC?`}</DialogTitle>
            <DialogDescription>Quality Control is switched off for this garage. The Job Card is completed and locked, and its invoice is drafted.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild><Button variant="ghost">Not Yet</Button></DialogClose>
            <Button disabled={pending} onClick={() => run(() => markCompletedWithoutQc(woId), () => setFinishOpen(false), { workOrderId: woId })}>
              Mark Completed
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Presence open={rwrOpen}>{(o) => <RwrDialog woId={woId} number={number} open={o} onOpenChange={setRwrOpen} />}</Presence>
      <Presence open={reopenOpen}>{(o) => <ReopenDialog woId={woId} number={number} open={o} onOpenChange={setReopenOpen} />}</Presence>
    </>
  );
}

function RwrDialog({ woId, number, open, onOpenChange }: { woId: string; number: string; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { pending, run } = useSheetAction();
  const form = useForm<RwrInput>({ resolver: zodResolver(rwrSchema), defaultValues: { reason: undefined, note: "" } });
  const errors = form.formState.errors;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Return {number} without repair?</DialogTitle>
          <DialogDescription>The visit closes as RWR, reserved parts go back to stock and the customer appears in RWR follow-ups. Fitted parts stay issued.</DialogDescription>
        </DialogHeader>
        <form
          id="rwr-form"
          method="post"
          noValidate
          className="flex flex-col gap-5"
          onSubmit={form.handleSubmit((v) => run(() => returnWithoutRepairFromSheet(woId, v), () => onOpenChange(false)))}
        >
          <FormField label="Reason" required error={errors.reason?.message}>
            {(p) => <FormSelect control={form.control} name="reason" options={RWR_OPTIONS} placeholder="Choose a reason" {...p} />}
          </FormField>
          <FormField label="Note" error={errors.note?.message}>
            {(p) => <Textarea {...p} {...form.register("note")} rows={3} />}
          </FormField>
        </form>
        <DialogFooter>
          <DialogClose asChild><Button variant="ghost">Keep Working</Button></DialogClose>
          <Button type="submit" form="rwr-form" variant="destructive" disabled={pending}>
            Mark RWR
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ReopenDialog({ woId, number, open, onOpenChange }: { woId: string; number: string; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { pending, run } = useSheetAction();
  const form = useForm<ReasonInput>({ resolver: zodResolver(reasonSchema), defaultValues: { reason: "" } });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Reopen {number}?</DialogTitle>
          <DialogDescription>Services and parts unlock, the visit goes back to In Service and it needs QC again. The reason goes on the timeline.</DialogDescription>
        </DialogHeader>
        <form id="reopen-form" method="post" noValidate onSubmit={form.handleSubmit((v) => run(() => reopenSheet(woId, v), () => onOpenChange(false)))}>
          <FormField label="Reason" required error={form.formState.errors.reason?.message}>
            {(p) => <Textarea {...p} {...form.register("reason")} rows={3} placeholder="Customer reports brake noise again" />}
          </FormField>
        </form>
        <DialogFooter>
          <DialogClose asChild><Button variant="ghost">Cancel</Button></DialogClose>
          <Button type="submit" form="reopen-form" disabled={pending}>
            Reopen
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
