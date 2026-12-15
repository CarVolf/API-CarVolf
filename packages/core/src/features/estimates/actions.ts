"use server";

import { emailAfterResponse } from "../../server/email/later";
import { emailEstimate } from "../../server/email/customer";
import { db } from "../../server/db";
import { assertCan, ForbiddenError } from "../../server/auth/session";
import { StockError } from "../../server/inventory/stock";
import { can } from "@bms-carvolf/authorization/access";
import { fieldErrorsFrom, type ActionResult } from "../../lib/action";
import type { Right } from "@bms-carvolf/config/modules";
import { JobError } from "../jobs/service";
import { WorkOrderError } from "../job-sheets/service";
import { estimateLabel, estimateSchema, formLines, rejectSchema, type EstimateInput, type RejectInput } from "./schemas";
import { approveEstimate, createEstimate, EstimateError, rejectEstimate, sendEstimate, updateEstimate } from "./service";

/*
 * Thin wrappers: assertCan first, Zod, then one transaction in the service (which writes the
 * job timeline and activity log). Business rule violations come back as a message.
 */

async function guard(right: Right) {
  try {
    return { ctx: await assertCan("estimates", right) };
  } catch (err) {
    if (err instanceof ForbiddenError) return { error: { ok: false as const, message: err.message } };
    throw err;
  }
}

function known(err: unknown): ActionResult<never> {
  if (err instanceof EstimateError || err instanceof JobError || err instanceof WorkOrderError || err instanceof StockError) return { ok: false, message: err.message };
  throw err;
}

const isUuid = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

/**
 * Save the builder. New estimates need "create"; changes (including revisions) need "edit".
 * Pass `jobId` for a new estimate, `estimateId` to change an existing one.
 */
export async function saveEstimate(
  target: { jobId: string } | { estimateId: string },
  input: EstimateInput,
): Promise<ActionResult<{ id: string; number: string; revised: boolean }>> {
  const g = await guard("estimateId" in target ? "edit" : "create");
  if (g.error) return g.error;
  const id = "estimateId" in target ? target.estimateId : target.jobId;
  if (!isUuid(id)) return { ok: false, message: "estimateId" in target ? "This estimate no longer exists." : "This job no longer exists." };
  const parsed = estimateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error) };
  const v = parsed.data;
  const send = v.intent === "send";
  if (send && !can(g.ctx.access, "estimates", "edit")) return { ok: false, message: "You don't have permission to send estimates. Save it as a draft." };
  const draft = { lines: formLines(v), discountMode: v.discountMode, discountValue: v.discountValue, withGst: v.withGst, notes: v.notes ?? null };
  try {
    const r = await db.transaction((tx) => ("estimateId" in target ? updateEstimate(tx, g.ctx, id, draft, send) : createEstimate(tx, g.ctx, id, draft, send)));
    const label = estimateLabel(r.number, r.version);
    if (send) emailAfterResponse(() => emailEstimate(g.ctx.garage.id, r.id));
    return {
      ok: true,
      data: { id: r.id, number: label, revised: r.revised },
      message: send ? `${label} saved and sent. It's emailed to the customer if they have an email; print it for them otherwise.` : r.revised ? `Saved as ${label}, a new draft version.` : `${label} saved as a draft.`,
    };
  } catch (err) {
    return known(err);
  }
}

export async function markEstimateSent(id: string): Promise<ActionResult> {
  const g = await guard("edit");
  if (g.error) return g.error;
  if (!isUuid(id)) return { ok: false, message: "This estimate no longer exists." };
  try {
    const r = await db.transaction((tx) => sendEstimate(tx, g.ctx, id));
    emailAfterResponse(() => emailEstimate(g.ctx.garage.id, id));
    return { ok: true, data: undefined, message: `${r.number} marked as sent. It's emailed to the customer if they have an email; print it for them otherwise.` };
  } catch (err) {
    return known(err);
  }
}

export async function approveCustomerEstimate(id: string): Promise<ActionResult<{ workOrderId: string; workOrderNumber: string }>> {
  const g = await guard("edit");
  if (g.error) return g.error;
  if (!isUuid(id)) return { ok: false, message: "This estimate no longer exists." };
  try {
    const r = await db.transaction((tx) => approveEstimate(tx, g.ctx, id));
    const pending = r.workOrder.pending ? ` ${r.workOrder.pending} part${r.workOrder.pending === 1 ? " is" : "s are"} short and will be ordered.` : "";
    return {
      ok: true,
      data: { workOrderId: r.workOrder.id, workOrderNumber: r.workOrder.number },
      message: `${r.label} approved. Job card ${r.workOrder.number} ${r.workOrder.created ? "opened" : "updated"}.${pending}`,
    };
  } catch (err) {
    return known(err);
  }
}

export async function rejectCustomerEstimate(id: string, input: RejectInput): Promise<ActionResult<{ rwr: boolean }>> {
  const g = await guard("edit");
  if (g.error) return g.error;
  if (!isUuid(id)) return { ok: false, message: "This estimate no longer exists." };
  const parsed = rejectSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error) };
  try {
    const r = await db.transaction((tx) => rejectEstimate(tx, g.ctx, id, { reason: parsed.data.reason, note: parsed.data.note ?? null }));
    return {
      ok: true,
      data: { rwr: r.rwr },
      message: r.rwr ? `${r.label} rejected. The job is marked return without repair.` : `${r.label} rejected. Work continues on job card ${r.workOrderNumber}.`,
    };
  } catch (err) {
    return known(err);
  }
}
