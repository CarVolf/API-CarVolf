import "server-only";
import { and, asc, count, desc, eq, ilike, isNotNull, isNull, or, sql, type SQL } from "drizzle-orm";
import { db } from "../../server/db";
import { customer, job, rwrCase, user, vehicle } from "@bms-carvolf/database/schema";
import type { DbOrTx } from "../../server/db/types";
import { getJobSummary, getJobTimeline } from "../jobs/queries";
import { registrationKey } from "../../lib/numbering";
import { offsetOf, type ListParams } from "../../lib/list-params";
import {
  FOLLOW_UP_KEYS,
  RWR_PERIODS,
  RWR_REASON_KEYS,
  RWR_STAGE_KEYS,
  type FollowUpKey,
  type RwrFilters,
  type RwrPeriod,
  type RwrReasonKey,
  type RwrStageKey,
} from "./schemas";

/*
 * Reads for the RWR screen, CSV and printed report. Callers pass the garage and active branch
 * from a page or handler that has passed requireModule/assertCan("rwr"); every query joins the
 * case to its job and filters by garage and branch.
 */

const isUuid = (v: string | undefined): v is string => !!v && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const istDayStart = sql`(date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata')`;

/** Cases raised in the period: today (India time) plus the previous days-1 calendar days. */
function periodFilter(period: RwrPeriod): SQL | undefined {
  const days = RWR_PERIODS.find((p) => p.key === period)?.days;
  if (!days) return undefined;
  return sql`${rwrCase.createdAt} >= ${istDayStart} - (${days - 1} * interval '1 day')`;
}

function searchFilter(q: string | undefined): SQL | undefined {
  if (!q) return undefined;
  const key = registrationKey(q);
  const digits = q.replace(/\D/g, "");
  return or(
    ilike(job.jobNumber, `%${q}%`),
    ilike(customer.name, `%${q}%`),
    key ? ilike(vehicle.registrationKey, `%${key}%`) : undefined,
    digits.length >= 3 ? ilike(customer.phone, `%${digits}%`) : undefined,
  );
}

function scope(garageId: string, branchId: string, period: RwrPeriod): SQL {
  return and(eq(rwrCase.garageId, garageId), eq(job.garageId, garageId), eq(job.branchId, branchId), periodFilter(period))!;
}

function listWhere(garageId: string, branchId: string, f: RwrFilters): SQL {
  return and(
    scope(garageId, branchId, f.period),
    f.tab === "awaiting" ? isNull(rwrCase.handedBackAt) : f.tab === "handed_back" ? isNotNull(rwrCase.handedBackAt) : undefined,
    f.reason ? eq(rwrCase.reason, f.reason) : undefined,
    searchFilter(f.q),
  )!;
}

export type RwrStats = {
  total: number;
  awaiting: number;
  rejectedEstimates: number;
  topReason: { reason: RwrReasonKey; count: number } | null;
  /** Reasons with at least one case, most common first. */
  byReason: { reason: RwrReasonKey; count: number }[];
  /** All five stages in visit order, zeros included. */
  byStage: { stage: RwrStageKey; count: number }[];
  /** All four outcomes, zeros included. */
  byFollowUp: { status: FollowUpKey; count: number }[];
  /** Tab counts for the period, or for one reason within it. */
  tabs: (reason?: RwrReasonKey) => { awaiting: number; handed_back: number; all: number };
};

/** Stats and breakdowns for the period and branch (the reason filter and tab don't narrow them). */
export async function rwrStats(garageId: string, branchId: string, period: RwrPeriod, q: DbOrTx = db): Promise<RwrStats> {
  const rows = await q
    .select({
      reason: rwrCase.reason,
      stage: rwrCase.stage,
      status: rwrCase.followUpStatus,
      handedBack: sql<boolean>`${rwrCase.handedBackAt} is not null`,
      n: count(),
    })
    .from(rwrCase)
    .innerJoin(job, eq(job.id, rwrCase.jobId))
    .where(scope(garageId, branchId, period))
    .groupBy(rwrCase.reason, rwrCase.stage, rwrCase.followUpStatus, sql`${rwrCase.handedBackAt} is not null`);

  const reason = new Map<RwrReasonKey, number>();
  const stage = new Map<RwrStageKey, number>();
  const follow = new Map<FollowUpKey, number>();
  const open = new Map<RwrReasonKey, number>();
  let total = 0;
  let awaiting = 0;
  for (const r of rows) {
    total += r.n;
    if (!r.handedBack) {
      awaiting += r.n;
      open.set(r.reason, (open.get(r.reason) ?? 0) + r.n);
    }
    reason.set(r.reason, (reason.get(r.reason) ?? 0) + r.n);
    stage.set(r.stage, (stage.get(r.stage) ?? 0) + r.n);
    follow.set(r.status, (follow.get(r.status) ?? 0) + r.n);
  }
  // Most common first; ties keep the configured reason order.
  const byReason = RWR_REASON_KEYS.map((k) => ({ reason: k, count: reason.get(k) ?? 0 }))
    .filter((r) => r.count > 0)
    .sort((a, b) => b.count - a.count);
  return {
    total,
    awaiting,
    rejectedEstimates: stage.get("estimate") ?? 0,
    topReason: byReason[0] ?? null,
    byReason,
    byStage: RWR_STAGE_KEYS.map((k) => ({ stage: k, count: stage.get(k) ?? 0 })),
    byFollowUp: FOLLOW_UP_KEYS.map((k) => ({ status: k, count: follow.get(k) ?? 0 })),
    tabs: (only) => {
      const all = only ? (reason.get(only) ?? 0) : total;
      const waiting = only ? (open.get(only) ?? 0) : awaiting;
      return { awaiting: waiting, handed_back: all - waiting, all };
    },
  };
}

export type RwrRow = {
  id: string;
  jobId: string;
  jobNumber: string;
  customer: string;
  phone: string;
  vehicle: string;
  registrationNo: string;
  reason: RwrReasonKey;
  reasonNote: string | null;
  stage: RwrStageKey;
  raisedAt: string;
  followUpStatus: FollowUpKey;
  followUpNotes: string | null;
  followUpAt: string | null;
  handedBackAt: string | null;
  returnedJobNumber: string | null;
};

const returnedJob = sql<string | null>`(select rj.job_number from job rj where rj.id = ${rwrCase.returnedJobId} and rj.garage_id = ${rwrCase.garageId})`;

function selectRows(q: DbOrTx, where: SQL) {
  return q
    .select({
      id: rwrCase.id,
      jobId: job.id,
      jobNumber: job.jobNumber,
      customer: customer.name,
      phone: customer.phone,
      make: vehicle.make,
      model: vehicle.model,
      registrationNo: vehicle.registrationNo,
      reason: rwrCase.reason,
      reasonNote: rwrCase.reasonNote,
      stage: rwrCase.stage,
      raisedAt: rwrCase.createdAt,
      followUpStatus: rwrCase.followUpStatus,
      followUpNotes: rwrCase.followUpNotes,
      followUpAt: rwrCase.followUpAt,
      handedBackAt: rwrCase.handedBackAt,
      returnedJobNumber: returnedJob,
    })
    .from(rwrCase)
    .innerJoin(job, eq(job.id, rwrCase.jobId))
    .innerJoin(customer, eq(customer.id, job.customerId))
    .innerJoin(vehicle, eq(vehicle.id, job.vehicleId))
    .where(where)
    .orderBy(desc(rwrCase.createdAt), asc(rwrCase.id));
}

const iso = (d: Date | string | null) => (d == null ? null : new Date(d).toISOString());

function toRow(r: Awaited<ReturnType<typeof selectRows>>[number]): RwrRow {
  return {
    id: r.id,
    jobId: r.jobId,
    jobNumber: r.jobNumber,
    customer: r.customer,
    phone: r.phone,
    vehicle: `${r.make} ${r.model}`,
    registrationNo: r.registrationNo,
    reason: r.reason,
    reasonNote: r.reasonNote,
    stage: r.stage,
    raisedAt: iso(r.raisedAt)!,
    followUpStatus: r.followUpStatus,
    followUpNotes: r.followUpNotes,
    followUpAt: iso(r.followUpAt),
    handedBackAt: iso(r.handedBackAt),
    returnedJobNumber: r.returnedJobNumber,
  };
}

export async function listRwrCases(garageId: string, branchId: string, f: RwrFilters, params: Pick<ListParams, "page" | "size">, q: DbOrTx = db) {
  const where = listWhere(garageId, branchId, f);
  const [rows, [{ total }]] = await Promise.all([
    selectRows(q, where).limit(params.size).offset(offsetOf({ page: params.page, size: params.size })),
    q
      .select({ total: count() })
      .from(rwrCase)
      .innerJoin(job, eq(job.id, rwrCase.jobId))
      .innerJoin(customer, eq(customer.id, job.customerId))
      .innerJoin(vehicle, eq(vehicle.id, job.vehicleId))
      .where(where),
  ]);
  return { rows: rows.map(toRow), total };
}

/** Every matching case (CSV and printed report), capped so one export can't run away. */
export const RWR_EXPORT_LIMIT = 5000;
export async function rwrCasesForExport(garageId: string, branchId: string, f: RwrFilters, q: DbOrTx = db): Promise<RwrRow[]> {
  const rows = await selectRows(q, listWhere(garageId, branchId, f)).limit(RWR_EXPORT_LIMIT);
  return rows.map(toRow);
}

/** Everything the selected-case panel shows. The case's branch must be one the person can see. */
export async function getRwrCase(garageId: string, branchIds: string[], caseId: string | undefined, q: DbOrTx = db) {
  if (!isUuid(caseId)) return null;
  const [row] = await q
    .select({ c: rwrCase, branchId: job.branchId, raisedBy: user.name, returnedJobNumber: returnedJob, closedAt: job.closedAt })
    .from(rwrCase)
    .innerJoin(job, eq(job.id, rwrCase.jobId))
    .leftJoin(user, eq(user.id, rwrCase.raisedBy))
    .where(and(eq(rwrCase.id, caseId), eq(rwrCase.garageId, garageId), eq(job.garageId, garageId)));
  if (!row || !branchIds.includes(row.branchId)) return null;
  const [summary, timeline] = await Promise.all([getJobSummary(garageId, row.c.jobId), getJobTimeline(garageId, row.c.jobId, 30)]);
  if (!summary) return null;
  return {
    case: row.c,
    raisedBy: row.raisedBy,
    closedAt: row.closedAt,
    returnedJob: row.c.returnedJobId && row.returnedJobNumber ? { id: row.c.returnedJobId, jobNumber: row.returnedJobNumber } : null,
    job: summary,
    timeline,
  };
}
export type RwrCaseDetail = NonNullable<Awaited<ReturnType<typeof getRwrCase>>>;
