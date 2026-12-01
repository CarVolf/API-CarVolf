"use server";

import { db } from "@/server/db";
import { assertPlatform, ForbiddenError } from "@/server/auth/session";
import { fieldErrorsFrom, type ActionResult } from "@/lib/action";
import { approveSchema, rejectSchema, type ApproveInput, type RejectInput } from "./schemas";
import { changePlan, SubscriptionError } from "@/features/platform/subscriptions";
import { approveChangeRequest, ApprovalError, rejectChangeRequest, type PlanChanger } from "./service";

function refused(err: unknown): ActionResult<never> {
  if (err instanceof ForbiddenError) return { ok: false, message: err.message };
  throw err;
}

export async function approveChangeRequestAction(id: string, input: ApproveInput): Promise<ActionResult<{ stale?: boolean }>> {
  let ctx;
  try {
    ctx = await assertPlatform("approvals");
  } catch (err) {
    return refused(err);
  }
  const parsed = approveSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the note.", fieldErrors: fieldErrorsFrom(parsed.error) };
  const { note, acknowledgeStale } = parsed.data;
  // Plan upgrade requests go through the Garages console's changePlan (limits, trial carry-over).
  const planChanger: PlanChanger = (tx, _actor, garageId, planId, cycle) => changePlan(tx, { kind: "platform", ctx }, garageId, planId, cycle, { note, requestId: id });
  try {
    await db.transaction((tx) => approveChangeRequest(tx, ctx, id, { note, acknowledgeStale, changePlan: planChanger }));
    return { ok: true, data: {}, message: "Change approved and applied." };
  } catch (err) {
    if (err instanceof ApprovalError) return { ok: false, message: err.message, ...(err.code === "stale" ? { fieldErrors: { stale: [err.message] } } : {}) };
    if (err instanceof SubscriptionError) return { ok: false, message: err.message };
    throw err;
  }
}

export async function rejectChangeRequestAction(id: string, input: RejectInput): Promise<ActionResult> {
  let ctx;
  try {
    ctx = await assertPlatform("approvals");
  } catch (err) {
    return refused(err);
  }
  const parsed = rejectSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Enter why the change is rejected.", fieldErrors: fieldErrorsFrom(parsed.error) };
  try {
    await db.transaction((tx) => rejectChangeRequest(tx, ctx, id, parsed.data.note));
    return { ok: true, data: undefined, message: "Change rejected. The current value stays." };
  } catch (err) {
    if (err instanceof ApprovalError) return { ok: false, message: err.message };
    throw err;
  }
}
