import "server-only";
import { can } from "@bms-carvolf/authorization/access";
import { ApiError } from "../../server/api/handler";
import type { GarageContext } from "../../server/auth/session";
import { JOB_SHEET_TABS, type JobSheetTab } from "./schemas";
import type { JobSheetDetail } from "./queries";

/*
 * The mobile API's view of job cards (GET /api/v1/job-cards, /api/v1/job-cards/{id}). The queries
 * are the web's own; this file only picks the fields the app shows and says which buttons apply,
 * using the same rules as sheet-actions.tsx. The server still checks every action.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A job card or task id from the path; anything else is a 404, as an unknown id would be. */
export function idFromPath(value: string | string[] | undefined, gone = "This job card no longer exists."): string {
  const id = Array.isArray(value) ? value[0] : value;
  if (!id || !UUID.test(id)) throw new ApiError(404, "not_found", gone);
  return id;
}

export function listFilters(url: URL): { tab: JobSheetTab; engineer?: string } {
  const tab = url.searchParams.get("tab");
  return {
    tab: tab && (JOB_SHEET_TABS as readonly string[]).includes(tab) ? (tab as JobSheetTab) : "all",
    // The app's "My Jobs": the person's own staff record is the engineer.
    engineer: url.searchParams.get("assigned") === "me" ? "me" : undefined,
  };
}

const OPEN = ["received", "in_progress", "awaiting_parts", "paused"];
const CLOSED = ["delivered", "rwr", "cancelled"];

/** Which workflow buttons the app shows for this sheet and person. */
export function allowedActions(status: string, isLocked: boolean, ctx: GarageContext) {
  const edit = can(ctx.access, "job_sheets", "edit");
  const open = !isLocked && OPEN.includes(status);
  return {
    start: edit && status === "received",
    pause: edit && (status === "in_progress" || status === "awaiting_parts"),
    resume: edit && status === "paused",
    complete: edit && open && status !== "received" && status !== "paused",
    updateTasks: edit && open && status !== "paused",
    /** Add or remove requested services and service, part, labour and other-charge lines (the workflow's assertOpen). */
    editLines: edit && open,
    /** Add or remove inspection points (the workflow's assertInspectable: not closed, not locked). */
    inspect: edit && !isLocked && !CLOSED.includes(status),
  };
}

/** A part line's batches; null for everything else, and for parts that don't keep them. `firstId`: the batch chosen on the web. */
function lineBatches(l: JobSheetDetail["lines"][number]) {
  if (!l.batches) return null;
  return {
    firstId: l.batchId,
    inStock: l.batches.inStock.map((b) => ({ id: b.id, batchNo: b.batchNo, expiresOn: b.expiresOn, onHand: b.onHand, expired: b.expired, soon: b.soon })),
    used: l.batches.used.map((b) => ({ batchNo: b.batchNo, expiresOn: b.expiresOn, quantity: b.quantity })),
  };
}

export function jobCardDetail(d: JobSheetDetail, ctx: GarageContext) {
  const iso = (v: Date | string | null | undefined) => (v ? new Date(v).toISOString() : null);
  return {
    id: d.wo.id,
    number: d.wo.number,
    status: d.wo.status,
    isLocked: d.wo.isLocked,
    instructions: d.wo.instructions,
    startedAt: iso(d.wo.startedAt),
    expectedDeliveryAt: iso(d.wo.expectedDeliveryAt),
    completedAt: iso(d.wo.completedAt),
    engineer: d.engineer,
    bay: d.bayName,
    job: {
      id: d.job.id,
      jobNumber: d.job.jobNumber,
      complaint: d.job.complaint,
      odometerIn: d.job.odometerIn,
      /** Kept for older app builds; no longer recorded, so null on new visits. */
      fuelIn: d.job.fuelIn,
      checkedInAt: iso(d.job.checkedInAt),
      advisor: d.job.advisor?.name ?? null,
    },
    customer: { name: d.job.customer.name, phone: d.job.customer.phone },
    vehicle: {
      registrationNo: d.job.vehicle.registrationNo,
      make: d.job.vehicle.make,
      model: d.job.vehicle.model,
      variant: d.job.vehicle.variant,
      fuelType: d.job.vehicle.fuelType,
      colour: d.job.vehicle.colour,
      year: d.job.vehicle.year,
    },
    tasks: d.tasks.map((t) => ({ id: t.id, title: t.title, action: t.action, status: t.status, estimatedMinutes: t.estimatedMinutes, completedAt: iso(t.completedAt) })),
    // Prices stay on the web: the app's job card is the workshop view. underWarranty: the customer isn't charged for the part.
    lines: d.lines.map((l) => ({ id: l.id, kind: l.kind, description: l.description, partNumber: l.partNumber, quantity: l.quantity, unit: l.unit, availability: l.availability, underWarranty: l.underWarranty, batches: lineBatches(l) })),
    inspectionPoints: d.inspectionPoints.map((p) => ({ id: p.id, title: p.title, result: p.result, note: p.note, photoUrl: p.photoUrl, author: p.author, createdAt: iso(p.createdAt) })),
    actions: allowedActions(d.wo.status, d.wo.isLocked, ctx),
    /** QC on: completing sends the sheet to the QC inspector instead of locking it. */
    qc: ctx.access.modules.includes("qc"),
  };
}
