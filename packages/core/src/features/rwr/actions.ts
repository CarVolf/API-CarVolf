"use server";

import { db } from "../../server/db";
import { assertCan, ForbiddenError } from "../../server/auth/session";
import { fieldErrorsFrom, type ActionResult } from "../../lib/action";
import { JobError } from "../jobs/service";
import { followUpSchema, type FollowUpInput } from "./schemas";
import { markHandedBack, RwrError, updateFollowUp } from "./service";

/*
 * RWR actions: assertCan("rwr", "edit") first, Zod, then one transaction in the RWR service
 * (which writes job_event and activity_log). Rule violations come back as a message.
 */

const isUuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const GONE = "This RWR case no longer exists.";

function known(err: unknown): ActionResult<never> {
  if (err instanceof ForbiddenError || err instanceof RwrError || err instanceof JobError) return { ok: false, message: err.message };
  throw err;
}

export async function saveRwrFollowUp(caseId: string, input: FollowUpInput): Promise<ActionResult> {
  try {
    const ctx = await assertCan("rwr", "edit");
    if (!isUuid(caseId)) return { ok: false, message: GONE };
    const parsed = followUpSchema.safeParse(input);
    if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error) };
    const r = await db.transaction((tx) =>
      updateFollowUp(tx, ctx, caseId, { status: parsed.data.status, notes: parsed.data.notes ?? null, followUpOn: parsed.data.followUpOn ?? null }),
    );
    return { ok: true, data: undefined, message: `Follow-up saved for ${r.jobNumber}.` };
  } catch (err) {
    return known(err);
  }
}

export async function markRwrHandedBack(caseId: string): Promise<ActionResult> {
  try {
    const ctx = await assertCan("rwr", "edit");
    if (!isUuid(caseId)) return { ok: false, message: GONE };
    const r = await db.transaction((tx) => markHandedBack(tx, ctx, caseId));
    return { ok: true, data: undefined, message: `${r.jobNumber} handed back to the customer.` };
  } catch (err) {
    return known(err);
  }
}
