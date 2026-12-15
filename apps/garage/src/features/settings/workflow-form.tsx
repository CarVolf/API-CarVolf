"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { StatusBadge } from "@/components/carvolf/status-badge";
import { Button } from "@bms-carvolf/ui/button";
import { Switch } from "@bms-carvolf/ui/switch";
import { useUnsavedChanges } from "@/components/forms/use-unsaved-changes";
import { markerColor } from "@bms-carvolf/core/config/status";
import type { WorkflowModule } from "@bms-carvolf/authorization/access";
import { saveWorkflowSettings } from "@bms-carvolf/core/features/settings/actions";
import { workflowSettingsSchema, type WorkflowSettings } from "@bms-carvolf/core/features/settings/settings-schemas";

const STEPS: { key: WorkflowModule; label: string; on: string; off: string }[] = [
  {
    key: "check_in",
    label: "Check-In",
    on: "Vehicles are checked in first, then sent to inspection, estimate or straight to a Job Card.",
    off: "Job Cards are created directly with the customer, vehicle and odometer.",
  },
  {
    key: "inspections",
    label: "Inspections",
    on: "Inspection checklists can open a Job Card with its tasks and parts.",
    off: "No inspection step. Estimates and Job Cards still work.",
  },
  {
    key: "qc",
    label: "Quality Control",
    on: "Work Complete sends the Job Card to QC; it's completed and invoiced when QC passes.",
    off: "Work Complete completes the Job Card and drafts its invoice. It's recorded as completed without QC.",
  },
];

export function WorkflowForm({ defaults, inPlan, canEdit }: { defaults: WorkflowSettings; inPlan: WorkflowModule[]; canEdit: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const form = useForm<WorkflowSettings>({
    resolver: zodResolver(workflowSettingsSchema) as never,
    defaultValues: defaults,
  });
  const { handleSubmit, control, formState } = form;
  const unsaved = useUnsavedChanges(formState.isDirty && !pending);
  const values = useWatch({ control }) as WorkflowSettings;

  function submit(v: WorkflowSettings) {
    startTransition(async () => {
      const result = await saveWorkflowSettings(v);
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      toast.success(result.message);
      form.reset(v);
      router.refresh();
    });
  }

  return (
    <form method="post" onSubmit={handleSubmit(submit)} className="flex max-w-[720px] flex-col gap-4" noValidate>
      <p className="text-sm text-muted-foreground">
        Job Cards, Ready to Deliver and Completed Jobs are always on. Turn on the extra steps your workshop uses; their tabs appear under Job Cards.
      </p>
      <div className="flex flex-col divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
        {STEPS.map((s) => {
          const available = inPlan.includes(s.key);
          return (
            <Controller
              key={s.key}
              control={control}
              name={s.key}
              render={({ field }) => (
                <label className="flex items-center justify-between gap-4 p-4">
                  <span className="min-w-0">
                    <span className="flex items-center gap-2 text-sm font-medium text-foreground">
                      {s.label}
                      {!available && <StatusBadge tone={markerColor}>Not in Plan</StatusBadge>}
                    </span>
                    <span className="block text-sm text-muted-foreground">{values[s.key] ? s.on : s.off}</span>
                  </span>
                  <Switch checked={field.value} onCheckedChange={field.onChange} disabled={!canEdit || (!available && !field.value)} aria-label={s.label} />
                </label>
              )}
            />
          );
        })}
      </div>
      {canEdit && (
        <div className="flex justify-end">
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : "Save Workflow"}
          </Button>
        </div>
      )}
      {unsaved.dialog}
    </form>
  );
}
