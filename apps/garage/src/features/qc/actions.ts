"use server";

import { emailAfterResponse } from "@/server/email/later";
import { emailJobUpdate } from "@/server/email/customer";
import { db } from "@/server/db";
import { assertCan, ForbiddenError } from "@/server/auth/session";
import { fieldErrorsFrom, type ActionResult } from "@/lib/action";
import { JobError } from "@/features/jobs/service";
import { WorkOrderError } from "@/features/job-sheets/service";
import { InvoiceError } from "@/features/invoices/service";
import { QcError, submitQcCheck } from "./service";
import { qcSubmitSchema, type QcSubmitInput } from "./schemas";

const isUuid = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

/** Submit a QC attempt: assertCan first, Zod, then one transaction in the QC service. */
export async function submitQc(workOrderId: string, input: QcSubmitInput): Promise<ActionResult<{ result: "pass" | "fail" }>> {
  let ctx;
  try {
    ctx = await assertCan("qc", "create");
  } catch (err) {
    if (err instanceof ForbiddenError) return { ok: false, message: err.message };
    throw err;
  }
  if (!isUuid(workOrderId)) return { ok: false, message: "This job card no longer exists." };
  const parsed = qcSubmitSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Mark every item pass or fail.", fieldErrors: fieldErrorsFrom(parsed.error) };
  const v = parsed.data;
  try {
    const r = await db.transaction((tx) =>
      submitQcCheck(tx, ctx, {
        workOrderId,
        inspectorStaffId: v.inspectorStaffId,
        notes: v.notes ?? null,
        items: v.items.map((i) => ({ section: i.section, item: i.item, passed: i.passed, remarks: i.remarks ?? null })),
      }),
    );
    if (r.result === "pass") emailAfterResponse(() => emailJobUpdate(ctx.garage.id, "ready_for_delivery", { workOrderId }));
    return {
      ok: true,
      data: { result: r.result },
      message:
        r.result === "pass"
          ? `${r.number} passed QC. The vehicle is ready for delivery and a draft invoice is ready.`
          : `${r.number} failed QC on ${r.failed} ${r.failed === 1 ? "item" : "items"}; rework tasks added.`,
    };
  } catch (err) {
    if (err instanceof QcError || err instanceof WorkOrderError || err instanceof JobError || err instanceof InvoiceError) return { ok: false, message: err.message };
    throw err;
  }
}
