import "server-only";
import { and, asc, count, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { byLastActivity } from "@/features/jobs/last-activity";
import { db } from "@/server/db";
import { bay, customer, job, jobEvent, qcCheck, qcCheckItem, staff, vehicle, workOrder, workOrderTask } from "@bms-carvolf/database/schema";
import { requireModule, type GarageContext } from "@/server/auth/session";
import { offsetOf, type ListParams } from "@/lib/list-params";
import { getJobSummary } from "@/features/jobs/queries";

/*
 * QC reads for the active branch. Every query filters by garage; a checklist opens only for a
 * sheet at a branch the person can see.
 */

const isUuid = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

export type QcQueueRow = {
  id: string;
  number: string;
  jobNumber: string;
  vehicle: string;
  registrationNo: string;
  customerName: string;
  engineer: string | null;
  bay: string | null;
  waitingSince: string;
  attempt: number;
};

/** Sheets awaiting QC, longest waiting first. Waiting since = the latest Work Complete. */
export async function qcQueue(): Promise<QcQueueRow[]> {
  const ctx = await requireModule("qc");
  const g = ctx.garage.id;
  // Per sheet in the queue (a few dozen), not aggregated over the garage's whole history.
  const completedAt = sql<Date | null>`(select max(${jobEvent.createdAt}) from ${jobEvent} where ${jobEvent.garageId} = ${g} and ${jobEvent.jobId} = "job"."id" and ${jobEvent.type} = 'work_completed')`;
  const attempts = sql<number>`(select count(*) from ${qcCheck} where ${qcCheck.garageId} = ${g} and ${qcCheck.workOrderId} = "work_order"."id")::int`;
  const waiting = sql<Date>`coalesce(${completedAt}, ${workOrder.updatedAt})`;
  const rows = await db
    .select({
      id: workOrder.id,
      number: workOrder.number,
      jobNumber: job.jobNumber,
      make: vehicle.make,
      model: vehicle.model,
      registrationNo: vehicle.registrationNo,
      customerName: customer.name,
      engineer: staff.name,
      bay: bay.name,
      waitingSince: waiting,
      attempts,
    })
    .from(workOrder)
    .innerJoin(job, eq(job.id, workOrder.jobId))
    .innerJoin(vehicle, eq(vehicle.id, job.vehicleId))
    .innerJoin(customer, eq(customer.id, job.customerId))
    .leftJoin(staff, eq(staff.id, workOrder.engineerStaffId))
    .leftJoin(bay, eq(bay.id, workOrder.bayId))
    .where(and(eq(workOrder.garageId, g), eq(job.branchId, ctx.branch.id), eq(workOrder.status, "awaiting_qc")))
    .orderBy(byLastActivity(sql`${workOrder.updatedAt}`))
    .limit(200);
  return rows.map((r) => ({
    id: r.id,
    number: r.number,
    jobNumber: r.jobNumber,
    vehicle: `${r.make} ${r.model}`,
    registrationNo: r.registrationNo,
    customerName: r.customerName,
    engineer: r.engineer,
    bay: r.bay,
    waitingSince: new Date(r.waitingSince).toISOString(),
    attempt: Number(r.attempts) + 1,
  }));
}

/** Pending QC · 7-day pass rate · Ready for Delivery · top 5 failed items in 30 days. */
export async function qcStats() {
  const ctx = await requireModule("qc");
  const g = ctx.garage.id;
  const b = ctx.branch.id;
  const [[pending], [rate], [ready], failures] = await Promise.all([
    db
      .select({ n: count() })
      .from(workOrder)
      .innerJoin(job, eq(job.id, workOrder.jobId))
      .where(and(eq(workOrder.garageId, g), eq(job.branchId, b), eq(workOrder.status, "awaiting_qc"))),
    db
      .select({
        total: sql<number>`count(*)::int`,
        passed: sql<number>`count(*) filter (where ${qcCheck.result} = 'pass')::int`,
      })
      .from(qcCheck)
      .innerJoin(workOrder, eq(workOrder.id, qcCheck.workOrderId))
      .innerJoin(job, eq(job.id, workOrder.jobId))
      .where(and(eq(qcCheck.garageId, g), eq(job.branchId, b), sql`${qcCheck.checkedAt} >= now() - interval '7 days'`)),
    db.select({ n: count() }).from(job).where(and(eq(job.garageId, g), eq(job.branchId, b), eq(job.stage, "ready_for_delivery"))),
    db
      .select({ section: qcCheckItem.section, item: qcCheckItem.item, n: sql<number>`count(*)::int` })
      .from(qcCheckItem)
      .innerJoin(qcCheck, eq(qcCheck.id, qcCheckItem.qcCheckId))
      .innerJoin(workOrder, eq(workOrder.id, qcCheck.workOrderId))
      .innerJoin(job, eq(job.id, workOrder.jobId))
      .where(and(eq(qcCheck.garageId, g), eq(job.branchId, b), eq(qcCheckItem.passed, false), sql`${qcCheck.checkedAt} >= now() - interval '30 days'`))
      .groupBy(qcCheckItem.section, qcCheckItem.item)
      .orderBy(desc(sql`count(*)`), asc(qcCheckItem.item))
      .limit(5),
  ]);
  return {
    pending: pending?.n ?? 0,
    passRate: rate && rate.total > 0 ? Math.round((rate.passed / rate.total) * 100) : null,
    checks7d: rate?.total ?? 0,
    readyForDelivery: ready?.n ?? 0,
    failures,
  };
}

export const QC_HISTORY_SORT = ["checked", "score"] as const;

export type QcHistoryRow = {
  id: string;
  workOrderId: string;
  number: string;
  jobNumber: string;
  vehicle: string;
  registrationNo: string;
  attempt: number;
  result: "pass" | "fail";
  score: number;
  inspector: string | null;
  failedItems: string[];
  checkedAt: string;
};

export async function qcHistory(params: ListParams, filters: { result?: string } = {}, scope?: GarageContext) {
  const ctx = scope ?? (await requireModule("qc"));
  const g = ctx.garage.id;
  const result = filters.result === "pass" || filters.result === "fail" ? eq(qcCheck.result, filters.result) : undefined;
  const q = params.q?.trim();
  const where = and(
    eq(qcCheck.garageId, g),
    eq(job.branchId, ctx.branch.id),
    sql`${qcCheck.checkedAt} is not null`,
    result,
    q ? sql`(${workOrder.number} ilike ${`%${q}%`} or ${vehicle.registrationNo} ilike ${`%${q}%`} or ${job.jobNumber} ilike ${`%${q}%`})` : undefined,
  );
  const sortCol = params.sort?.field === "score" ? qcCheck.score : qcCheck.checkedAt;
  const order = params.sort ? (params.sort.dir === "asc" ? asc(sortCol) : desc(sortCol)) : desc(qcCheck.checkedAt);
  const [rows, [{ total }]] = await Promise.all([
    db
      .select({
        id: qcCheck.id,
        workOrderId: workOrder.id,
        number: workOrder.number,
        jobNumber: job.jobNumber,
        make: vehicle.make,
        model: vehicle.model,
        registrationNo: vehicle.registrationNo,
        attempt: qcCheck.attempt,
        result: qcCheck.result,
        score: qcCheck.score,
        inspector: staff.name,
        checkedAt: qcCheck.checkedAt,
        failedItems: sql<string[]>`coalesce((select array_agg(${qcCheckItem.item} order by ${qcCheckItem.sortOrder}) from ${qcCheckItem} where ${qcCheckItem.qcCheckId} = ${qcCheck.id} and ${qcCheckItem.passed} = false), '{}')`,
      })
      .from(qcCheck)
      .innerJoin(workOrder, eq(workOrder.id, qcCheck.workOrderId))
      .innerJoin(job, eq(job.id, workOrder.jobId))
      .innerJoin(vehicle, eq(vehicle.id, job.vehicleId))
      .leftJoin(staff, eq(staff.id, qcCheck.inspectorStaffId))
      .where(where)
      .orderBy(order, desc(qcCheck.id))
      .limit(params.size)
      .offset(offsetOf(params)),
    // job.vehicle_id is a NOT NULL foreign key: the vehicle join only matters to the search.
    q
      ? db
          .select({ total: count() })
          .from(qcCheck)
          .innerJoin(workOrder, eq(workOrder.id, qcCheck.workOrderId))
          .innerJoin(job, eq(job.id, workOrder.jobId))
          .innerJoin(vehicle, eq(vehicle.id, job.vehicleId))
          .where(where)
      : db.select({ total: count() }).from(qcCheck).innerJoin(workOrder, eq(workOrder.id, qcCheck.workOrderId)).innerJoin(job, eq(job.id, workOrder.jobId)).where(where),
  ]);
  return {
    total,
    rows: rows.map(
      (r): QcHistoryRow => ({
        id: r.id,
        workOrderId: r.workOrderId,
        number: r.number,
        jobNumber: r.jobNumber,
        vehicle: `${r.make} ${r.model}`,
        registrationNo: r.registrationNo,
        attempt: r.attempt,
        result: r.result ?? "fail",
        score: r.score ?? 0,
        inspector: r.inspector,
        failedItems: r.failedItems ?? [],
        checkedAt: new Date(r.checkedAt!).toISOString(),
      }),
    ),
  };
}

/** A sheet for the checklist: the visit, what was done, earlier attempts and inspectors. */
export async function getQcSheet(woId: string) {
  const ctx = await requireModule("qc");
  const g = ctx.garage.id;
  if (!isUuid(woId)) return null;
  const [row] = await db
    .select({ wo: workOrder, branchId: job.branchId, engineer: staff.name, bayName: bay.name })
    .from(workOrder)
    .innerJoin(job, eq(job.id, workOrder.jobId))
    .leftJoin(staff, eq(staff.id, workOrder.engineerStaffId))
    .leftJoin(bay, eq(bay.id, workOrder.bayId))
    .where(and(eq(workOrder.id, woId), eq(workOrder.garageId, g)));
  if (!row || !ctx.branches.some((b) => b.id === row.branchId)) return null;
  const [summary, tasks, checks, inspectors] = await Promise.all([
    getJobSummary(g, row.wo.jobId),
    db
      .select({ id: workOrderTask.id, title: workOrderTask.title, status: workOrderTask.status })
      .from(workOrderTask)
      .where(eq(workOrderTask.workOrderId, row.wo.id))
      .orderBy(asc(workOrderTask.sortOrder)),
    db
      .select({ id: qcCheck.id, attempt: qcCheck.attempt, result: qcCheck.result, score: qcCheck.score, checkedAt: qcCheck.checkedAt, inspector: staff.name, notes: qcCheck.notes })
      .from(qcCheck)
      .leftJoin(staff, eq(staff.id, qcCheck.inspectorStaffId))
      .where(and(eq(qcCheck.garageId, g), eq(qcCheck.workOrderId, row.wo.id)))
      .orderBy(desc(qcCheck.attempt)),
    db
      .select({ value: staff.id, label: staff.name })
      .from(staff)
      .where(and(eq(staff.garageId, g), eq(staff.status, "active"), isNull(staff.deletedAt)))
      .orderBy(asc(staff.name)),
  ]);
  if (!summary) return null;
  const failed = checks.length
    ? await db
        .select({ qcCheckId: qcCheckItem.qcCheckId, item: qcCheckItem.item, remarks: qcCheckItem.remarks })
        .from(qcCheckItem)
        .where(and(inArray(qcCheckItem.qcCheckId, checks.map((c) => c.id)), eq(qcCheckItem.passed, false)))
        .orderBy(asc(qcCheckItem.sortOrder))
    : [];
  return {
    wo: row.wo,
    engineer: row.engineer,
    bayName: row.bayName,
    job: summary,
    tasks,
    checks: checks.map((c) => ({ ...c, failed: failed.filter((f) => f.qcCheckId === c.id) })),
    inspectors,
    defaultInspectorId: ctx.staff.id,
  };
}
