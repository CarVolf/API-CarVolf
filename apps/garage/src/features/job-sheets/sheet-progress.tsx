import { Check } from "lucide-react";
import { cn } from "@bms-carvolf/ui/utils";
import type { WoStatus } from "@bms-carvolf/core/features/job-sheets/schemas";

type Step = "received" | "in_progress" | "quality_check" | "ready" | "delivered";
const LABELS: Record<Step, string> = {
  received: "Received",
  in_progress: "In Progress",
  quality_check: "Quality Check",
  ready: "Ready for Delivery",
  delivered: "Completed",
};

/** The step a sheet status sits on (null when the sheet was closed without finishing). */
function stepOf(status: WoStatus, qc: boolean): Step | null {
  switch (status) {
    case "received":
      return "received";
    case "in_progress":
    case "awaiting_parts":
    case "paused":
      return "in_progress";
    case "awaiting_qc":
      return qc ? "quality_check" : "in_progress";
    case "completed":
      return "ready";
    case "delivered":
      return "delivered";
    default:
      return null;
  }
}

/** Index of the current step for a sheet status (-1 when the sheet was closed without finishing). */
export function progressStep(status: WoStatus, qc = true): number {
  const step = stepOf(status, qc);
  return step ? stepsFor(qc).indexOf(step) : -1;
}

function stepsFor(qc: boolean): Step[] {
  return qc ? ["received", "in_progress", "quality_check", "ready", "delivered"] : ["received", "in_progress", "ready", "delivered"];
}

/** Received › In Progress › Quality Check (when the garage uses QC) › Ready for Delivery › Completed. */
export function SheetProgress({ status, qc = true }: { status: WoStatus; qc?: boolean }) {
  const steps = stepsFor(qc);
  const current = progressStep(status, qc);
  const last = steps.length - 1;
  return (
    <ol aria-label="Job Card progress" className={cn("grid gap-2", qc ? "grid-cols-5" : "grid-cols-4")}>
      {steps.map((key, i) => {
        const label = LABELS[key];
        const done = current > i || (current === last && i === last);
        const active = current === i && current !== last;
        return (
          <li key={key} aria-current={active ? "step" : undefined} className="flex min-w-0 flex-col gap-2">
            <span className={cn("h-1.5 rounded-md", done ? "bg-primary" : active ? "bg-primary/40" : "bg-muted")} />
            <span className={cn("flex items-center gap-1 truncate text-xs font-medium", done || active ? "text-foreground" : "text-muted-foreground")}>
              {done && <Check className="size-3 shrink-0" aria-hidden />}
              <span className="truncate">{label}</span>
              {done && <span className="sr-only">(done)</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
