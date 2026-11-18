"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ClipboardCheck, FileText, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField } from "@/components/forms/form-field";
import { SelectInput } from "@/components/forms/fields";
import { INSPECTION_TYPES } from "@/config/checklists";
import { priorityTag } from "@/config/status";
import { PRIORITIES, TYPE_KEYS, type StartInspectionInput } from "@/features/inspections/schemas";
import { returnJobWithoutRepair, sendToEstimate, sendToInspection } from "./actions";
import { RwrDialog } from "./rwr-dialog";
import { Presence } from "@/components/ui/presence";

const TYPE_OPTIONS = TYPE_KEYS.map((k) => ({ value: k, label: INSPECTION_TYPES[k] }));
const PRIORITY_OPTIONS = PRIORITIES.map((p) => ({ value: p, label: priorityTag[p].label }));

/** The three ways forward for a checked-in job. */
export function DecisionActions({ jobId, jobNumber, staff }: { jobId: string; jobNumber: string; staff: { id: string; name: string }[] }) {
  const router = useRouter();
  const [inspectOpen, setInspectOpen] = useState(false);
  const [rwrOpen, setRwrOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  function estimate() {
    startTransition(async () => {
      const r = await sendToEstimate(jobId);
      if (!r.ok) {
        toast.error(r.message);
        return;
      }
      toast.success(r.message);
      router.push(`/estimates/new?job=${jobId}`);
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <Button size="large" variant="secondary" className="justify-start" onClick={() => setInspectOpen(true)} disabled={pending}>
        <ClipboardCheck />
        Send to Inspection
      </Button>
      <Button size="large" variant="secondary" className="justify-start" onClick={estimate} disabled={pending}>
        <FileText />
        {pending ? "Moving…" : "Send to Estimate"}
      </Button>
      <Button size="large" variant="secondary" className="justify-start" onClick={() => setRwrOpen(true)} disabled={pending}>
        <Undo2 />
        Return Without Repair
      </Button>
      <Presence open={inspectOpen}>{(o) => <StartInspectionDialog open={o} onOpenChange={setInspectOpen} jobId={jobId} jobNumber={jobNumber} staff={staff} />}</Presence>
      <Presence open={rwrOpen}>
        {(o) => (
          <RwrDialog
            open={o}
            onOpenChange={setRwrOpen}
            jobNumber={jobNumber}
            onSubmit={(input) => returnJobWithoutRepair(jobId, input)}
            onDone={() => router.refresh()}
          />
        )}
      </Presence>
    </div>
  );
}

function StartInspectionDialog({
  open,
  onOpenChange,
  jobId,
  jobNumber,
  staff,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  jobId: string;
  jobNumber: string;
  staff: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [values, setValues] = useState<StartInspectionInput>({ type: "pre_service", priority: "medium", inspectorStaffId: "" });
  const [pending, startTransition] = useTransition();
  const staffOptions = [{ value: "", label: "Not assigned" }, ...staff.map((s) => ({ value: s.id, label: s.name }))];

  function submit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const r = await sendToInspection(jobId, values);
      if (!r.ok) {
        toast.error(r.message);
        return;
      }
      toast.success(r.message);
      router.push(`/inspections/${r.data.id}`);
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form method="post" onSubmit={submit} className="flex flex-col gap-5" noValidate>
          <DialogHeader>
            <DialogTitle>Send {jobNumber} to Inspection</DialogTitle>
            <DialogDescription>Opens the standard checklist. Completing it creates the job sheet.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-5 sm:grid-cols-2">
            <FormField label="Type" required>
              {(p) => <SelectInput {...p} value={values.type} onChange={(v) => setValues((s) => ({ ...s, type: v as StartInspectionInput["type"] }))} options={TYPE_OPTIONS} />}
            </FormField>
            <FormField label="Priority" required>
              {(p) => (
                <SelectInput {...p} value={values.priority} onChange={(v) => setValues((s) => ({ ...s, priority: v as StartInspectionInput["priority"] }))} options={PRIORITY_OPTIONS} />
              )}
            </FormField>
          </div>
          <FormField label="Inspector">
            {(p) => <SelectInput {...p} value={values.inspectorStaffId ?? ""} onChange={(v) => setValues((s) => ({ ...s, inspectorStaffId: v }))} options={staffOptions} />}
          </FormField>
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="transparent" />}>Cancel</DialogClose>
            <Button type="submit" disabled={pending}>
              {pending ? "Starting…" : "Start Inspection"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
