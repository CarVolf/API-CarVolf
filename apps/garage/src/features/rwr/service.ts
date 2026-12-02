import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { job, rwrCase } from "@bms-carvolf/database/schema";
import type { Tx } from "@/server/db/types";
import { logActivity } from "@/server/audit";
import { addJobEvent } from "@/features/jobs/events";
import { lockJob, type ServiceActor } from "@/features/jobs/service";
import { formatDate } from "@bms-carvolf/utils/format";
import { FOLLOW_UP_LABELS, SETTABLE_FOLLOW_UPS } from "./schemas";

/*
 * RWR follow-up and handover. Each runs in the caller's transaction, locks the case row, and
 * writes the visit timeline (job_event) and activity_log alongside the change.
 */

export class RwrError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RwrError";
  }
}

type RwrRow = typeof rwrCase.$inferSelect;

async function lockCase(tx: Tx, garageId: string, id: string): Promise<RwrRow & { jobNumber: string }> {
  const [row] = await tx
    .select({ c: rwrCase, jobNumber: job.jobNumber })
    .from(rwrCase)
    .innerJoin(job, eq(job.id, rwrCase.jobId))
    .where(and(eq(rwrCase.id, id), eq(rwrCase.garageId, garageId), eq(job.garageId, garageId)))
    .for("update", { of: rwrCase });
  if (!row) throw new RwrError("This RWR case no longer exists.");
  return { ...row.c, jobNumber: row.jobNumber };
}

export type FollowUpUpdate = {
  status: (typeof SETTABLE_FOLLOW_UPS)[number];
  notes?: string | null;
  /** YYYY-MM-DD, the next call or the day the customer was reached (India time). */
  followUpOn?: string | null;
};

/** Record the follow-up outcome. "Returned" belongs to Check-In, so a returned case is closed here. */
export async function updateFollowUp(tx: Tx, ctx: ServiceActor, caseId: string, input: FollowUpUpdate) {
  if (!(SETTABLE_FOLLOW_UPS as readonly string[]).includes(input.status)) throw new RwrError("Choose the follow-up outcome.");
  if (input.followUpOn && !/^\d{4}-\d{2}-\d{2}$/.test(input.followUpOn)) throw new RwrError("Choose a valid follow-up date.");
  const c = await lockCase(tx, ctx.garage.id, caseId);
  if (c.followUpStatus === "returned") throw new RwrError(`The customer already came back for ${c.jobNumber}; follow-up is closed.`);
  const notes = input.notes?.trim() || null;
  const followUpAt = input.followUpOn ? new Date(`${input.followUpOn}T00:00:00+05:30`) : null;
  await tx
    .update(rwrCase)
    .set({ followUpStatus: input.status, followUpNotes: notes, followUpAt, updatedAt: sql`now()` })
    .where(eq(rwrCase.id, c.id));
  const label = FOLLOW_UP_LABELS[input.status];
  const message = `RWR follow-up: ${label.toLowerCase()}${followUpAt ? ` (${formatDate(followUpAt)})` : ""}`;
  await addJobEvent(tx, ctx, c.jobId, "rwr_follow_up", message, { status: input.status, followUpOn: input.followUpOn ?? null });
  await logActivity(tx, ctx, {
    action: "update",
    entityType: "rwr_case",
    entityId: c.id,
    summary: `Follow-up on ${c.jobNumber}: ${label.toLowerCase()}`,
    before: { followUpStatus: c.followUpStatus, followUpNotes: c.followUpNotes, followUpAt: c.followUpAt },
    after: { followUpStatus: input.status, followUpNotes: notes, followUpAt },
  });
  return { jobNumber: c.jobNumber };
}

/** The vehicle went back to the customer unrepaired: stamp the handover and close the visit. */
export async function markHandedBack(tx: Tx, ctx: ServiceActor, caseId: string) {
  const c = await lockCase(tx, ctx.garage.id, caseId);
  if (c.handedBackAt) throw new RwrError(`${c.jobNumber} was already handed back.`);
  const current = await lockJob(tx, ctx.garage.id, c.jobId);
  await tx.update(rwrCase).set({ handedBackAt: sql`now()`, updatedAt: sql`now()` }).where(eq(rwrCase.id, c.id));
  if (!current.closedAt) {
    await tx
      .update(job)
      .set({ closedAt: sql`now()`, updatedAt: sql`now()` })
      .where(and(eq(job.id, current.id), eq(job.garageId, ctx.garage.id)));
  }
  await addJobEvent(tx, ctx, c.jobId, "rwr_handed_back", "Vehicle handed back to the customer without repair");
  await logActivity(tx, ctx, { action: "status_change", entityType: "rwr_case", entityId: c.id, summary: `Handed back ${c.jobNumber} without repair` });
  return { jobNumber: c.jobNumber };
}
