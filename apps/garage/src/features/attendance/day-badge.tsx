import { StatusBadge, statusToneClass } from "@/components/carvolf/status-badge";
import { attendanceDay, leaveStatus } from "@bms-carvolf/core/config/status";
import { cn } from "@bms-carvolf/ui/utils";
import { DAY_CODES, type DayKind } from "@bms-carvolf/core/features/attendance/rules";

type Shown = Exclude<DayKind, "open" | "not_employed">;

export function isShown(kind: DayKind): kind is Shown {
  return kind !== "open" && kind !== "not_employed";
}

/** A day's status as a tag ("Present", "On Leave"). */
export function DayBadge({ kind, label }: { kind: DayKind; label?: string }) {
  if (!isShown(kind)) return <StatusBadge tone="neutral">{label ?? (kind === "open" ? "Not Marked" : "—")}</StatusBadge>;
  const tag = attendanceDay[kind];
  return <StatusBadge tone={tag.color}>{label ?? tag.label}</StatusBadge>;
}

/** The short code in a register cell ("P", "LV"), toned like its tag. */
export function DayCode({ kind, className }: { kind: DayKind; className?: string }) {
  if (!isShown(kind)) return null;
  return (
    <span className={cn("inline-flex h-6 min-w-7 items-center justify-center rounded-sm px-1 text-xs font-medium", statusToneClass[attendanceDay[kind].color], className)}>
      {DAY_CODES[kind]}
    </span>
  );
}

export function LeaveStatusBadge({ status }: { status: keyof typeof leaveStatus }) {
  const tag = leaveStatus[status];
  return <StatusBadge tone={tag.color}>{tag.label}</StatusBadge>;
}

/** Legend for the register and calendar. */
export function DayLegend() {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted-foreground" aria-label="Legend">
      {(Object.keys(DAY_CODES) as Shown[]).map((k) => (
        <li key={k} className="flex items-center gap-1.5">
          <DayCode kind={k} />
          {attendanceDay[k].label}
        </li>
      ))}
    </ul>
  );
}
