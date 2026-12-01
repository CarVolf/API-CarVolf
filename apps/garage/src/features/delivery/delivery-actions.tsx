"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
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

export function RwrDialog({ jobId, jobNumber, open, onOpenChange }: { jobId: string; jobNumber: string; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { pending, run } = useRun();
  const form = useForm<RwrInput>({ resolver: zodResolver(rwrSchema), defaultValues: { reason: undefined, note: "" } });
  const errors = form.formState.errors;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Return {jobNumber} without repair?</DialogTitle>
          <DialogDescription>
            The visit closes as RWR and the customer appears in RWR follow-ups.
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
          <DialogClose asChild><Button variant="ghost">Keep for Delivery</Button></DialogClose>
          <Button type="submit" form="delivery-rwr-form" variant="destructive" disabled={pending}>
            Mark RWR
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ReopenDialog({
  jobId,
  jobNumber,
  invoiceIssued,
  open,
  onOpenChange,
}: {
  jobId: string;
  jobNumber: string;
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
          <DialogTitle>{invoiceIssued ? `Void ${invoiceIssued} first` : `Reopen the job card for ${jobNumber}?`}</DialogTitle>
          <DialogDescription>
            {invoiceIssued
              ? `Invoice ${invoiceIssued} has been issued for this visit. Void it from Invoices, then reopen the job card here.`
              : `The vehicle goes back to In Service and needs QC again. The delivery checklist is cleared.`}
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
          <DialogClose asChild><Button variant="ghost">{invoiceIssued ? "Close" : "Cancel"}</Button></DialogClose>
          {!invoiceIssued && (
            <Button type="submit" form="delivery-reopen-form" disabled={pending}>
              Reopen Job Card
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
