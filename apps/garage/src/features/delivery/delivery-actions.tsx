"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { RotateCcw, Undo2 } from "lucide-react";
import { FormField } from "@/components/forms/form-field";
import { FormSelect } from "@/components/forms/fields";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { RWR_REASONS } from "@/config/checklists";
import { rwrSchema, type RwrInput } from "@/features/job-sheets/schemas";
import type { ActionResult } from "@/lib/action";
import { reopenFromDeliveryAction, returnWithoutRepairFromDelivery } from "./actions";
import { reasonSchema, type ReasonInput } from "./schemas";
import { Presence } from "@/components/ui/presence";

const RWR_OPTIONS = Object.entries(RWR_REASONS).map(([value, label]) => ({ value, label }));

function useRun() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  function run(action: () => Promise<ActionResult>, onDone: () => void) {
    startTransition(async () => {
      const r = await action();
      if (!r.ok) {
        toast.error(r.message);
        return;
      }
      if (r.message) toast.success(r.message);
      onDone();
      router.refresh();
    });
  }
  return { pending, run };
}

/** Header actions before exit: RWR (rwr.create) and Reopen Job Sheet (job_sheets.settings). */
export function DeliveryActions({
  jobId,
  jobNumber,
  activePass,
  invoiceIssued,
  can,
}: {
  jobId: string;
  jobNumber: string;
  activePass: string | null;
  invoiceIssued: string | null;
  can: { rwr: boolean; reopen: boolean };
}) {
  const [rwrOpen, setRwrOpen] = useState(false);
  const [reopenOpen, setReopenOpen] = useState(false);
  return (
    <>
      {can.rwr && (
        <Button variant="secondary" onClick={() => setRwrOpen(true)}>
          <Undo2 />
          RWR
        </Button>
      )}
      {can.reopen && (
        <Button variant="secondary" onClick={() => setReopenOpen(true)}>
          <RotateCcw />
          Reopen Job Sheet
        </Button>
      )}
      <Presence open={rwrOpen}>{(o) => <RwrDialog jobId={jobId} jobNumber={jobNumber} activePass={activePass} open={o} onOpenChange={setRwrOpen} />}</Presence>
      <Presence open={reopenOpen}>{(o) => <ReopenDialog jobId={jobId} jobNumber={jobNumber} activePass={activePass} invoiceIssued={invoiceIssued} open={o} onOpenChange={setReopenOpen} />}</Presence>
    </>
  );
}

function RwrDialog({ jobId, jobNumber, activePass, open, onOpenChange }: { jobId: string; jobNumber: string; activePass: string | null; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { pending, run } = useRun();
  const form = useForm<RwrInput>({ resolver: zodResolver(rwrSchema), defaultValues: { reason: undefined, note: "" } });
  const errors = form.formState.errors;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Return {jobNumber} without repair?</DialogTitle>
          <DialogDescription>
            The visit closes as RWR and the customer appears in RWR follow-ups.{activePass ? ` Gate pass ${activePass} is cancelled; its QR and OTP stop working.` : ""}
          </DialogDescription>
        </DialogHeader>
        <form id="delivery-rwr-form" method="post" noValidate className="flex flex-col gap-5" onSubmit={form.handleSubmit((v) => run(() => returnWithoutRepairFromDelivery(jobId, v), () => onOpenChange(false)))}>
          <FormField label="Reason" required error={errors.reason?.message}>
            {(p) => <FormSelect control={form.control} name="reason" options={RWR_OPTIONS} placeholder="Choose a reason" {...p} />}
          </FormField>
          <FormField label="Note" error={errors.note?.message}>
            {(p) => <Textarea {...p} {...form.register("note")} rows={3} />}
          </FormField>
        </form>
        <DialogFooter>
          <DialogClose render={<Button variant="transparent" />}>Keep for Delivery</DialogClose>
          <Button type="submit" form="delivery-rwr-form" variant="danger" disabled={pending}>
            Mark RWR
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ReopenDialog({
  jobId,
  jobNumber,
  activePass,
  invoiceIssued,
  open,
  onOpenChange,
}: {
  jobId: string;
  jobNumber: string;
  activePass: string | null;
  invoiceIssued: string | null;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const { pending, run } = useRun();
  const form = useForm<ReasonInput>({ resolver: zodResolver(reasonSchema), defaultValues: { reason: "" } });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{invoiceIssued ? `Void ${invoiceIssued} first` : `Reopen the job sheet for ${jobNumber}?`}</DialogTitle>
          <DialogDescription>
            {invoiceIssued
              ? `Invoice ${invoiceIssued} has been issued for this visit. Void it from Invoices, then reopen the job sheet here.`
              : `The vehicle goes back to In Service and needs QC again. The handover checklist is cleared${activePass ? ` and gate pass ${activePass} is cancelled` : ""}.`}
          </DialogDescription>
        </DialogHeader>
        {!invoiceIssued && (
          <form id="delivery-reopen-form" method="post" noValidate onSubmit={form.handleSubmit((v) => run(() => reopenFromDeliveryAction(jobId, v), () => onOpenChange(false)))}>
            <FormField label="Reason" required error={form.formState.errors.reason?.message}>
              {(p) => <Textarea {...p} {...form.register("reason")} rows={3} placeholder="Customer reports brake noise on the test drive" />}
            </FormField>
          </form>
        )}
        <DialogFooter>
          <DialogClose render={<Button variant="transparent" />}>{invoiceIssued ? "Close" : "Cancel"}</DialogClose>
          {!invoiceIssued && (
            <Button type="submit" form="delivery-reopen-form" disabled={pending}>
              Reopen Job Sheet
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
