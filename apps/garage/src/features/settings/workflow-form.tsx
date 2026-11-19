"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useUnsavedChanges } from "@/components/forms/use-unsaved-changes";
import { markerColor } from "@/config/status";
import type { WorkflowModule } from "@/lib/access";
import { saveWorkflowSettings } from "./actions";
import { workflowSettingsSchema, type WorkflowSettings } from "./settings-schemas";

const STEPS: { key: WorkflowModule; label: string; on: string; off: string }[] = [
  {
    key: "check_in",
    label: "Check-In",
    on: "Vehicles are checked in first, then sent to inspection, estimate or straight to a Service Order.",
    off: "Service Orders are created directly with the customer, vehicle and odometer.",
  },
  {
    key: "inspections",
    label: "Inspections",
    on: "Inspection checklists can open a Service Order with its tasks and parts.",
    off: "No inspection step. Estimates and Service Orders still work.",
  },
  {
    key: "qc",
    label: "Quality Control",
    on: "Work Complete sends the Service Order to QC; it's completed and invoiced when QC passes.",
    off: "Work Complete completes the Service Order and drafts its invoice. It's recorded as completed without QC.",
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
      <p className="txt-compact-small text-ui-fg-subtle">
        Service Orders, Vehicle Delivery and Completed Services are always on. Turn on the extra steps your workshop uses; their tabs appear under Service Orders.
      </p>
      <div className="flex flex-col divide-y divide-ui-border-base overflow-hidden rounded-card hairline border-ui-border-base bg-ui-bg-base">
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
                    <span className="flex items-center gap-2 txt-compact-small-plus text-ui-fg-base">
                      {s.label}
                      {!available && <Badge color={markerColor}>Not in Plan</Badge>}
                    </span>
                    <span className="block txt-compact-small text-ui-fg-subtle">{values[s.key] ? s.on : s.off}</span>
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
