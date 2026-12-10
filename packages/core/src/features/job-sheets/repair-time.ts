/**
 * The two halves of a visit's turnaround shown on the job card:
 * - repair: job card created → work completed (QC pass, or completion without QC). A reopen clears
 *   completedAt, so the span runs again until the card is completed a second time.
 * - handover: the latest move to Ready for Delivery → vehicle delivered at the gate. Only while the
 *   visit is at Ready for Delivery or delivered: a visit reopened from delivery, or returned without
 *   repair from there, has no handover span.
 * A span with a start but no end is running and is measured to `now`. A span with no start is null.
 */
export type Span = { minutes: number; running: boolean; from: Date; to: Date | null };

export type RepairTimeInput = {
  createdAt: Date | string;
  completedAt: Date | string | null;
  /** The job card was closed without finishing the work (RWR or cancelled): the repair span stops. */
  closedWithoutWork: boolean;
  readyAt: Date | string | null;
  deliveredAt: Date | string | null;
  /** The visit's current stage (job.stage). */
  stage: string;
  now: Date;
};

function span(from: Date | string, to: Date | string | null, now: Date, canRun: boolean): Span | null {
  const start = new Date(from);
  if (!to && !canRun) return null;
  const end = to ? new Date(to) : now;
  return { minutes: Math.max(0, (end.getTime() - start.getTime()) / 60_000), running: !to, from: start, to: to ? end : null };
}

export function repairTimes(i: RepairTimeInput): { repair: Span | null; handover: Span | null } {
  return {
    repair: span(i.createdAt, i.completedAt, i.now, !i.closedWithoutWork),
    handover: i.readyAt && (i.stage === "ready_for_delivery" || i.stage === "delivered") ? span(i.readyAt, i.deliveredAt, i.now, true) : null,
  };
}
