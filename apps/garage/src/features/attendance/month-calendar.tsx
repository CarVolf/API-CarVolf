"use client";

import { useState } from "react";
import { PresenceFor } from "@bms-carvolf/ui/presence-for";
import { statusToneText } from "@/components/carvolf/status-badge";
import { attendanceDay } from "@bms-carvolf/core/config/status";
import { cn } from "@bms-carvolf/ui/utils";
import { MarkDayDialog, type MarkTarget } from "./mark-dialog";
import type { CalendarCell } from "./view";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/**
 * A month as a 7-column grid. With `mark` rights a day opens Mark Attendance; without, the grid
 * is read-only (My Attendance).
 */
export function MonthCalendar({ cells, offset, mark }: { cells: CalendarCell[]; offset: number; mark?: { edit: boolean; delete: boolean } }) {
  const [target, setTarget] = useState<MarkTarget | null>(null);
  const today = cells.find((c) => c.isToday)?.day;
  return (
    <>
      <div role="grid" aria-label="Month" className="grid grid-cols-7 gap-1.5">
        {WEEKDAYS.map((w) => (
          <div key={w} role="columnheader" className="pb-1 text-center text-xs font-medium text-muted-foreground">
            {w}
          </div>
        ))}
        {Array.from({ length: offset }, (_, i) => (
          <div key={`pad-${i}`} aria-hidden />
        ))}
        {cells.map((c) => {
          const tone = c.kind !== "open" && c.kind !== "not_employed" ? attendanceDay[c.kind].color : null;
          const future = today ? c.day > today : false;
          const clickable = Boolean(mark) && c.kind !== "not_employed";
          const body = (
            <>
              <span className={cn("text-sm font-medium tabular-nums", c.isToday && "text-primary")}>{c.n}</span>
              {c.label && <span className={cn("line-clamp-2 text-xs font-medium leading-tight", tone && statusToneText[tone])}>{c.label}</span>}
              {c.times && <span className="hidden text-xs leading-tight text-muted-foreground tabular-nums sm:block">{c.times}</span>}
            </>
          );
          const cls = cn(
            "flex min-h-20 flex-col items-start gap-0.5 rounded-md border border-border bg-card p-1.5 text-left sm:p-2",
            c.isToday && "border-primary",
            future && !c.label && "bg-muted/40",
            c.kind === "not_employed" && "opacity-50",
          );
          return clickable ? (
            <button key={c.day} type="button" role="gridcell" className={cn(cls, "hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring")} onClick={() => setTarget(c.target)} aria-label={`${c.day}${c.label ? `, ${c.label}` : ""}. Mark attendance`}>
              {body}
            </button>
          ) : (
            <div key={c.day} role="gridcell" className={cls} aria-label={`${c.day}${c.label ? `, ${c.label}` : ""}`}>
              {body}
            </div>
          );
        })}
      </div>
      {mark && (
        <PresenceFor value={target}>
          {(t, o) => <MarkDayDialog key={`${t.staffId}:${t.day}`} open={o} onOpenChange={(v) => !v && setTarget(null)} target={t} canEdit={mark.edit} canClear={mark.delete} />}
        </PresenceFor>
      )}
    </>
  );
}
