import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import type { WoStatus } from "./schemas";

const STEPS = ["Received", "In Progress", "Quality Check", "Ready for Delivery", "Completed"] as const;

/** Index of the current step for a sheet status (-1 when the sheet was closed without finishing). */
export function progressStep(status: WoStatus): number {
  switch (status) {
    case "received":
      return 0;
    case "in_progress":
    case "awaiting_parts":
    case "paused":
      return 1;
    case "awaiting_qc":
      return 2;
    case "completed":
      return 3;
    case "delivered":
      return 4;
    default:
      return -1;
  }
}

/** Received › In Progress › Quality Check › Ready for Delivery › Completed. */
export function SheetProgress({ status }: { status: WoStatus }) {
  const current = progressStep(status);
  return (
    <ol aria-label="Job sheet progress" className="grid grid-cols-5 gap-2">
      {STEPS.map((label, i) => {
        const done = current > i || (current === 4 && i === 4);
        const active = current === i && current !== 4;
        return (
          <li key={label} aria-current={active ? "step" : undefined} className="flex min-w-0 flex-col gap-2">
            <span className={cn("h-1.5 rounded-tag", done ? "bg-ui-bg-interactive" : active ? "bg-ui-bg-interactive/40" : "bg-ui-bg-component")} />
            <span className={cn("flex items-center gap-1 truncate txt-compact-xsmall-plus", done || active ? "text-ui-fg-base" : "text-ui-fg-muted")}>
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
