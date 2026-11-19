"use server";

import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/server/db";
import { garageService, part, staff, vehicle } from "@/server/db/schema";
import { liveInGarage } from "@/server/db/scope";
import { logActivity } from "@/server/audit";
import { assertCan, ForbiddenError, type GarageContext } from "@/server/auth/session";
import { StockError } from "@/server/inventory/stock";
import { can } from "@/lib/access";
import { fieldErrorsFrom, type ActionResult } from "@/lib/action";
import type { ModuleKey, Right } from "@/config/modules";
import { addJobEvent, checkInVehicle, findOpenJob, JobError, lockJob, setJobStage } from "@/features/jobs/service";
import { formLines, priceEstimate, resolveDiscount, subtotalOf } from "@/features/estimates/schemas";
import { createServiceOrderSchema, type CreateServiceOrderInput } from "./create-schema";
import { PurchaseOrderError } from "@/features/inventory/purchase-orders/service";
import { createWorkOrder, WorkOrderError, type PricedLineDraft } from "./service";
import {
  addRecommendation,
  addSheetLine,
  assignWorkOrder,
  completeAwaitingQc,
  completeWork,
  deleteRecommendation,
  pauseWorkOrder,
  raisePurchaseOrderForShortages,
  removeSheetLine,
  reopenWorkOrder,
  resumeWorkOrder,
  returnSheetWithoutRepair,
  setTaskStatus,
  startWorkOrder,
  updateInstructions,
  type TaskStatus,
} from "./workflow";
import {
  addLineSchema,
  assignSchema,
  indiaDateTime,
  instructionsSchema,
  reasonSchema,
  recommendationSchema,
  rwrSchema,
  TASK_STATUSES,
  type AddLineInput,
  type AssignInput,
  type ReasonInput,
  type RecommendationFormInput,
  type RwrInput,
} from "./schemas";

/*
 * Thin wrappers: assertCan first, Zod, then one transaction in the workflow service (which
 * writes job_event and activity_log). Rule violations come back as a message.
 */

const isUuid = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const GONE: ActionResult<never> = { ok: false, message: "This job sheet no longer exists." };

async function guard(module: ModuleKey, right: Right): Promise<{ ctx: GarageContext; error?: never } | { ctx?: never; error: ActionResult<never> }> {
  try {
    return { ctx: await assertCan(module, right) };
  } catch (err) {
    if (err instanceof ForbiddenError) return { error: { ok: false, message: err.message } };
    throw err;
  }
}

function known(err: unknown): ActionResult<never> {
  if (err instanceof WorkOrderError || err instanceof JobError || err instanceof StockError || err instanceof PurchaseOrderError) return { ok: false, message: err.message };
  throw err;
}

async function run<T>(module: ModuleKey, right: Right, id: string, work: (ctx: GarageContext) => Promise<T>, message: (r: T) => string): Promise<ActionResult> {
  const g = await guard(module, right);
  if (g.error) return g.error;
  if (!isUuid(id)) return GONE;
  try {
    const r = await work(g.ctx);
    return { ok: true, data: undefined, message: message(r) };
  } catch (err) {
    return known(err);
  }
}

type CreateServiceOrderResult = { id: string; number: string; jobNumber: string } | { openJob: { jobNumber: string } };

/**
 * Create Service Order (one page): opens the visit (Job ID) and its Service Order with its
 * services, parts and charges in one transaction. The owner comes from the vehicle record.
 * Lines are priced like an estimate (document discount spread over the lines; 0% without GST)
 * and parts reserve stock through createWorkOrder.
 */
export async function createServiceOrder(input: CreateServiceOrderInput): Promise<ActionResult<CreateServiceOrderResult>> {
  const g = await guard("job_sheets", "create");
  if (g.error) return g.error;
  const ctx = g.ctx;
  const parsed = createServiceOrderSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error) };
  const v = parsed.data;
  try {
    const [veh] = await db
      .select({ id: vehicle.id, customerId: vehicle.customerId, registrationNo: vehicle.registrationNo })
      .from(vehicle)
      .where(liveInGarage(vehicle, ctx.garage.id, eq(vehicle.id, v.vehicleId)));
    if (!veh) return { ok: false, message: "This vehicle is no longer in your garage. Search again.", fieldErrors: { vehicleId: ["Find the vehicle again."] } };
    if (v.engineerStaffId) {
      const [eng] = await db
        .select({ id: staff.id })
        .from(staff)
        .where(and(eq(staff.id, v.engineerStaffId), eq(staff.garageId, ctx.garage.id), eq(staff.status, "active"), isNull(staff.deletedAt)));
      if (!eng) return { ok: false, message: "Check the highlighted fields.", fieldErrors: { engineerStaffId: ["Choose an engineer from the list."] } };
    }
    if (!v.allowSecondOpenJob) {
      // Friendly warning before the transaction; checkInVehicle re-checks under a lock.
      const open = await db.transaction((tx) => findOpenJob(tx, ctx.garage.id, veh.id));
      if (open) return { ok: true, data: { openJob: { jobNumber: open.jobNumber } } };
    }
    const r = await db.transaction(async (tx) => {
      const visit = await checkInVehicle(tx, ctx, {
        branchId: ctx.branch.id,
        customerId: veh.customerId,
        vehicleId: veh.id,
        source: v.source,
        complaint: v.complaint,
        odometerIn: v.odometerIn,
        fuelIn: v.fuelIn ?? null,
        advisorStaffId: v.advisorStaffId ?? null,
        allowSecondOpenJob: v.allowSecondOpenJob,
      });
      const lines = formLines(v);
      const discount = resolveDiscount(subtotalOf(lines), v.discountMode, v.discountValue);
      const priced = priceEstimate(lines, { discount, withGst: v.withGst, interState: false });
      const wo = await createWorkOrder(tx, ctx, {
        jobId: visit.id,
        source: "manual",
        instructions: [v.complaint, v.notes].filter(Boolean).join("\n\n"),
        engineerStaffId: v.engineerStaffId ?? null,
        expectedDeliveryAt: v.expectedDate ? indiaDateTime(v.expectedDate) : null,
        tasks: lines.filter((l) => l.kind === "service" || l.kind === "labour").map((l) => ({ title: l.description, estimatedMinutes: l.minutes })),
        // Without GST every line is charged, and stored, at 0% (as on estimates).
        lines: priced.lines.map((l) => ({
          kind: l.kind,
          garageServiceId: l.garageServiceId,
          partId: l.partId,
          description: l.description,
          quantity: l.quantity,
          unitPrice: l.unitPrice,
          discount: l.discount,
          taxRate: l.chargedRate,
        })),
      });
      await setJobStage(tx, ctx, await lockJob(tx, ctx.garage.id, visit.id), "in_service", `Service Order ${wo.number} created`);
      await addJobEvent(tx, ctx, visit.id, "work_order_created", `Service Order ${wo.number} created`, { workOrderId: wo.id, source: "manual" });
      await logActivity(tx, ctx, { action: "create", entityType: "work_order", entityId: wo.id, summary: `Created Service Order ${wo.number} for ${veh.registrationNo} (${visit.jobNumber})` });
      return { id: wo.id, number: wo.number, jobNumber: visit.jobNumber };
    });
    return { ok: true, data: r, message: `Service Order ${r.number} created.` };
  } catch (err) {
    return known(err);
  }
}

export async function startWork(id: string) {
  return run("job_sheets", "edit", id, (ctx) => db.transaction((tx) => startWorkOrder(tx, ctx, id)), (r) => `Work started on ${r.number}.`);
}

export async function updateTask(id: string, taskId: string, status: string) {
  if (!isUuid(taskId) || !(TASK_STATUSES as readonly string[]).includes(status)) return { ok: false as const, message: "That task is no longer on the job sheet." };
  return run("job_sheets", "edit", id, (ctx) => db.transaction((tx) => setTaskStatus(tx, ctx, id, taskId, status as TaskStatus)), (r) => `${r.title}: ${r.status === "done" ? "done" : r.status === "skipped" ? "skipped" : "not done"}.`);
}

export async function pauseWork(id: string) {
  return run("job_sheets", "edit", id, (ctx) => db.transaction((tx) => pauseWorkOrder(tx, ctx, id)), (r) => `${r.number} paused.`);
}

export async function resumeWork(id: string) {
  return run("job_sheets", "edit", id, (ctx) => db.transaction((tx) => resumeWorkOrder(tx, ctx, id)), (r) => `${r.number} resumed.`);
}

/** QC is on for the garage when its session has the module (plan, overrides and Settings → Workflow). */
const qcOn = (ctx: GarageContext) => ctx.access.modules.includes("qc");

export async function markWorkComplete(id: string) {
  return run(
    "job_sheets",
    "edit",
    id,
    (ctx) => db.transaction((tx) => completeWork(tx, ctx, id, { qc: qcOn(ctx) })),
    (r) => {
      const parts = r.issued ? `; ${r.issued} ${r.issued === 1 ? "part" : "parts"} issued from stock` : "";
      return r.completed ? `${r.number} completed and its invoice drafted${parts}.` : `${r.number} is waiting for QC${parts}.`;
    },
  );
}

/** Complete a sheet still waiting for QC after the garage switched QC off. */
export async function markCompletedWithoutQc(id: string) {
  return run("job_sheets", "edit", id, (ctx) => db.transaction((tx) => completeAwaitingQc(tx, ctx, id, { qc: qcOn(ctx) })), (r) => `${r.number} completed and its invoice drafted.`);
}

/** A PO is an inventory document: needs Inventory "create" as well as seeing the sheet. */
export async function createPoForShortages(id: string): Promise<ActionResult<{ id: string; number: string }>> {
  const g = await guard("inventory", "create");
  if (g.error) return g.error;
  if (!can(g.ctx.access, "job_sheets", "view")) return { ok: false, message: "You don't have permission to do that." };
  if (!isUuid(id)) return GONE;
  try {
    const po = await db.transaction((tx) => raisePurchaseOrderForShortages(tx, g.ctx, id));
    return { ok: true, data: po, message: `${po.number} saved as a draft. Place it with the supplier from Purchase Orders.` };
  } catch (err) {
    return known(err);
  }
}

export async function reopenSheet(id: string, input: ReasonInput): Promise<ActionResult> {
  const g = await guard("job_sheets", "settings");
  if (g.error) return g.error;
  if (!isUuid(id)) return GONE;
  const parsed = reasonSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Give a reason.", fieldErrors: fieldErrorsFrom(parsed.error) };
  try {
    const r = await db.transaction((tx) => reopenWorkOrder(tx, g.ctx, id, parsed.data.reason));
    return { ok: true, data: undefined, message: `${r.number} reopened.` };
  } catch (err) {
    return known(err);
  }
}

export async function returnWithoutRepairFromSheet(id: string, input: RwrInput): Promise<ActionResult> {
  const g = await guard("rwr", "create");
  if (g.error) return g.error;
  if (!can(g.ctx.access, "job_sheets", "view")) return { ok: false, message: "You don't have permission to do that." };
  if (!isUuid(id)) return GONE;
  const parsed = rwrSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error) };
  try {
    const r = await db.transaction((tx) => returnSheetWithoutRepair(tx, g.ctx, id, { reason: parsed.data.reason, note: parsed.data.note ?? null }));
    return { ok: true, data: undefined, message: `${r.number} closed as RWR. Reserved parts went back to stock.` };
  } catch (err) {
    return known(err);
  }
}

export async function assignSheet(id: string, input: AssignInput): Promise<ActionResult> {
  const g = await guard("job_sheets", "edit");
  if (g.error) return g.error;
  if (!isUuid(id)) return GONE;
  const parsed = assignSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error) };
  const v = parsed.data;
  try {
    const r = await db.transaction((tx) =>
      assignWorkOrder(tx, g.ctx, id, {
        engineerStaffId: v.engineerStaffId,
        bayId: v.bayId,
        expectedDeliveryAt: v.expectedDate ? indiaDateTime(v.expectedDate, v.expectedTime) : null,
      }),
    );
    return { ok: true, data: undefined, message: `${r.number} updated.` };
  } catch (err) {
    return known(err);
  }
}

export async function saveInstructions(id: string, input: { instructions: string }): Promise<ActionResult> {
  const g = await guard("job_sheets", "edit");
  if (g.error) return g.error;
  if (!isUuid(id)) return GONE;
  const parsed = instructionsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Instructions are too long.", fieldErrors: fieldErrorsFrom(parsed.error) };
  try {
    await db.transaction((tx) => updateInstructions(tx, g.ctx, id, parsed.data.instructions));
    return { ok: true, data: undefined, message: "Instructions saved." };
  } catch (err) {
    return known(err);
  }
}

export async function addLine(id: string, input: AddLineInput): Promise<ActionResult> {
  const g = await guard("job_sheets", "edit");
  if (g.error) return g.error;
  if (!isUuid(id)) return GONE;
  const parsed = addLineSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error) };
  const v = parsed.data;
  const garageId = g.ctx.garage.id;
  try {
    const r = await db.transaction(async (tx) => {
      let line: PricedLineDraft;
      if (v.kind === "service") {
        const [s] = await tx
          .select({ id: garageService.id, name: garageService.name, taxRate: garageService.taxRate })
          .from(garageService)
          .where(and(eq(garageService.id, v.garageServiceId), eq(garageService.garageId, garageId), eq(garageService.isActive, true)));
        if (!s) throw new WorkOrderError("That service isn't in the catalogue.");
        line = { kind: "service", garageServiceId: s.id, description: s.name, quantity: v.quantity, unitPrice: v.unitPrice, discount: v.discount, taxRate: s.taxRate };
      } else if (v.kind === "part") {
        const [p] = await tx
          .select({ id: part.id, name: part.name, taxRate: part.taxRate })
          .from(part)
          .where(and(eq(part.id, v.partId), eq(part.garageId, garageId), isNull(part.deletedAt), eq(part.isActive, true)));
        if (!p) throw new WorkOrderError("That part isn't in the catalogue.");
        line = { kind: "part", partId: p.id, description: p.name, quantity: v.quantity, unitPrice: v.unitPrice, discount: v.discount, taxRate: p.taxRate };
      } else {
        line = { kind: "labour", description: v.description, quantity: v.quantity, unitPrice: v.unitPrice, discount: v.discount, taxRate: v.taxRate, unit: "hr" };
      }
      return { ...(await addSheetLine(tx, g.ctx, id, line)), description: line.description };
    });
    return { ok: true, data: undefined, message: r.pending ? `${r.description} added. Not enough in stock: the line is pending.` : `${r.description} added to ${r.number}.` };
  } catch (err) {
    return known(err);
  }
}

export async function removeLine(id: string, lineId: string) {
  if (!isUuid(lineId)) return { ok: false as const, message: "That line is no longer on the job sheet." };
  return run("job_sheets", "edit", id, (ctx) => db.transaction((tx) => removeSheetLine(tx, ctx, id, lineId)), (r) => `${r.description} removed.`);
}

export async function addRecommendationToSheet(id: string, input: RecommendationFormInput): Promise<ActionResult> {
  const g = await guard("job_sheets", "edit");
  if (g.error) return g.error;
  if (!isUuid(id)) return GONE;
  const parsed = recommendationSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error) };
  const v = parsed.data;
  try {
    await db.transaction((tx) => addRecommendation(tx, g.ctx, id, { text: v.text, priority: v.priority, dueKm: v.dueKm, dueDate: v.dueDate ? indiaDateTime(v.dueDate, "00:00") : null }));
    return { ok: true, data: undefined, message: "Recommendation added." };
  } catch (err) {
    return known(err);
  }
}

export async function removeRecommendation(id: string, recommendationId: string) {
  if (!isUuid(recommendationId)) return { ok: false as const, message: "That recommendation no longer exists." };
  return run("job_sheets", "edit", id, (ctx) => db.transaction((tx) => deleteRecommendation(tx, ctx, id, recommendationId)), () => "Recommendation removed.");
}
