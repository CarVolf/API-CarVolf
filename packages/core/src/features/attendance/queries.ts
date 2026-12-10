import "server-only";
import { and, asc, desc, eq, gte, inArray, isNull, lte, type SQL } from "drizzle-orm";
import { db } from "../../server/db";
import { garageSetting, holiday, leaveRequest, role, staff, staffAttendance } from "@bms-carvolf/database/schema";
import { inGarage, liveInGarage } from "@bms-carvolf/database/scope";
import type { DbOrTx } from "../../server/db/types";
import { SETTING_KEYS } from "../settings/settings-store";
import { leaveUsed, type Calendar, type DayRecord } from "./rules";
import { parseAttendanceSettings, PAID_LEAVE_TYPES, type AttendanceSettings, type LeaveType } from "./settings";

export async function getAttendanceSettings(garageId: string, tx: DbOrTx = db): Promise<AttendanceSettings> {
  const [row] = await tx.select({ value: garageSetting.value }).from(garageSetting).where(inGarage(garageSetting, garageId, eq(garageSetting.key, SETTING_KEYS.attendance)));
  return parseAttendanceSettings(row?.value);
}

export type AttendanceStaff = {
  id: string;
  name: string;
  employeeCode: string;
  roleName: string | null;
  designation: string | null;
  shift: string | null;
  joiningDate: string | null;
};

const staffColumns = {
  id: staff.id,
  name: staff.name,
  employeeCode: staff.employeeCode,
  roleName: role.name,
  designation: staff.designation,
  shift: staff.shift,
  joiningDate: staff.joiningDate,
};

/** Active staff whose attendance is kept, by name. */
export async function attendanceStaff(garageId: string, tx: DbOrTx = db): Promise<AttendanceStaff[]> {
  return tx
    .select(staffColumns)
    .from(staff)
    .leftJoin(role, eq(role.id, staff.roleId))
    .where(liveInGarage(staff, garageId, eq(staff.status, "active")))
    .orderBy(asc(staff.name));
}

/** One person in this garage (active or not, not archived), or null. */
export async function attendancePerson(garageId: string, staffId: string, tx: DbOrTx = db): Promise<AttendanceStaff | null> {
  const [row] = await tx
    .select(staffColumns)
    .from(staff)
    .leftJoin(role, eq(role.id, staff.roleId))
    .where(liveInGarage(staff, garageId, eq(staff.id, staffId)));
  return row ?? null;
}

export type StoredDay = DayRecord & {
  id: string;
  staffId: string;
  source: "manager" | "self" | "leave";
  checkOutSource: "manager" | "self" | "leave" | null;
  qrVerified: boolean;
  checkInDistanceM: number | null;
  note: string | null;
};

/** Recorded days between two dates, for everyone or one person. */
export async function recordsBetween(garageId: string, from: string, to: string, staffId?: string, tx: DbOrTx = db): Promise<StoredDay[]> {
  return tx
    .select({
      id: staffAttendance.id,
      staffId: staffAttendance.staffId,
      day: staffAttendance.day,
      status: staffAttendance.status,
      checkIn: staffAttendance.checkIn,
      checkOut: staffAttendance.checkOut,
      lateMinutes: staffAttendance.lateMinutes,
      overtimeMinutes: staffAttendance.overtimeMinutes,
      leaveType: staffAttendance.leaveType,
      source: staffAttendance.source,
      checkOutSource: staffAttendance.checkOutSource,
      qrVerified: staffAttendance.qrVerified,
      checkInDistanceM: staffAttendance.checkInDistanceM,
      note: staffAttendance.note,
    })
    .from(staffAttendance)
    .where(inGarage(staffAttendance, garageId, gte(staffAttendance.day, from), lte(staffAttendance.day, to), staffId ? eq(staffAttendance.staffId, staffId) : undefined));
}

/** Records grouped by person, then by day. */
export function byStaffAndDay(records: readonly StoredDay[]): Map<string, Map<string, StoredDay>> {
  const out = new Map<string, Map<string, StoredDay>>();
  for (const r of records) {
    let m = out.get(r.staffId);
    if (!m) out.set(r.staffId, (m = new Map()));
    m.set(r.day, r);
  }
  return out;
}

export type Holiday = { id: string; day: string; name: string };

export async function listHolidays(garageId: string, from: string, to: string, tx: DbOrTx = db): Promise<Holiday[]> {
  return tx
    .select({ id: holiday.id, day: holiday.day, name: holiday.name })
    .from(holiday)
    .where(inGarage(holiday, garageId, gte(holiday.day, from), lte(holiday.day, to)))
    .orderBy(asc(holiday.day));
}

/** Week offs, holidays and today, for working out derived days between two dates. */
export async function calendarFor(garageId: string, settings: AttendanceSettings, today: string, from: string, to: string, tx: DbOrTx = db): Promise<Calendar> {
  const hols = await listHolidays(garageId, from, to, tx);
  return { today, weekOff: settings.weekOff, holidays: new Map(hols.map((h) => [h.day, h.name])) };
}

export type LeaveRow = {
  id: string;
  staffId: string;
  staffName: string;
  employeeCode: string;
  type: LeaveType;
  fromDay: string;
  toDay: string;
  halfDay: boolean;
  reason: string;
  status: "pending" | "approved" | "rejected" | "cancelled";
  createdAt: Date;
  decidedAt: Date | null;
};

export const LEAVE_FILTERS = ["pending", "approved", "rejected", "all"] as const;
export type LeaveFilter = (typeof LEAVE_FILTERS)[number];

export async function listLeaveRequests(garageId: string, opts: { status?: LeaveFilter; staffId?: string; limit?: number } = {}, tx: DbOrTx = db): Promise<LeaveRow[]> {
  const conds: (SQL | undefined)[] = [
    opts.status && opts.status !== "all" ? eq(leaveRequest.status, opts.status) : undefined,
    opts.staffId ? eq(leaveRequest.staffId, opts.staffId) : undefined,
  ];
  return tx
    .select({
      id: leaveRequest.id,
      staffId: leaveRequest.staffId,
      staffName: staff.name,
      employeeCode: staff.employeeCode,
      type: leaveRequest.type,
      fromDay: leaveRequest.fromDay,
      toDay: leaveRequest.toDay,
      halfDay: leaveRequest.halfDay,
      reason: leaveRequest.reason,
      status: leaveRequest.status,
      createdAt: leaveRequest.createdAt,
      decidedAt: leaveRequest.decidedAt,
    })
    .from(leaveRequest)
    .innerJoin(staff, eq(staff.id, leaveRequest.staffId))
    .where(inGarage(leaveRequest, garageId, ...conds))
    .orderBy(opts.status === "pending" ? asc(leaveRequest.fromDay) : desc(leaveRequest.createdAt))
    .limit(opts.limit ?? 500);
}

export async function leaveCounts(garageId: string): Promise<Record<LeaveFilter, number>> {
  const rows = await db.select({ status: leaveRequest.status }).from(leaveRequest).where(inGarage(leaveRequest, garageId));
  const out: Record<LeaveFilter, number> = { pending: 0, approved: 0, rejected: 0, all: rows.length };
  for (const r of rows) if (r.status in out) out[r.status as Exclude<LeaveFilter, "all">]++;
  return out;
}

/** Pending or approved requests for one person that touch the given dates. */
export async function overlappingLeave(garageId: string, staffId: string, from: string, to: string, tx: DbOrTx = db) {
  return tx
    .select({ id: leaveRequest.id })
    .from(leaveRequest)
    .where(
      inGarage(
        leaveRequest,
        garageId,
        eq(leaveRequest.staffId, staffId),
        inArray(leaveRequest.status, ["pending", "approved"]),
        lte(leaveRequest.fromDay, to),
        gte(leaveRequest.toDay, from),
      ),
    );
}

export type LeaveBalance = { type: LeaveType; quota: number | null; used: number; pending: number; left: number | null };

/**
 * Leave per type for one person in a calendar year: quota from settings, used from recorded leave
 * days (approved leave and leave a manager marked), pending from open requests.
 */
export async function leaveBalances(
  garageId: string,
  staffId: string,
  year: number,
  settings: AttendanceSettings,
  pendingDays: (r: { fromDay: string; toDay: string; halfDay: boolean }) => number,
  tx: DbOrTx = db,
): Promise<LeaveBalance[]> {
  const from = `${year}-01-01`;
  const to = `${year}-12-31`;
  const [records, pending] = await Promise.all([
    tx
      .select({ status: staffAttendance.status, leaveType: staffAttendance.leaveType })
      .from(staffAttendance)
      .where(inGarage(staffAttendance, garageId, eq(staffAttendance.staffId, staffId), gte(staffAttendance.day, from), lte(staffAttendance.day, to))),
    tx
      .select({ type: leaveRequest.type, fromDay: leaveRequest.fromDay, toDay: leaveRequest.toDay, halfDay: leaveRequest.halfDay })
      .from(leaveRequest)
      .where(inGarage(leaveRequest, garageId, eq(leaveRequest.staffId, staffId), eq(leaveRequest.status, "pending"), gte(leaveRequest.fromDay, from), lte(leaveRequest.fromDay, to))),
  ]);
  const used = leaveUsed(records);
  const waiting: Record<LeaveType, number> = { casual: 0, sick: 0, earned: 0, unpaid: 0 };
  for (const p of pending) waiting[p.type] += pendingDays(p);
  return (["casual", "sick", "earned", "unpaid"] as const).map((type) => {
    const quota = (PAID_LEAVE_TYPES as readonly string[]).includes(type) ? settings.leaveQuota[type as "casual"] : null;
    return { type, quota, used: used[type], pending: waiting[type], left: quota == null ? null : Math.max(0, quota - used[type]) };
  });
}

/** The staff record of the signed-in person in this garage (for self-service), or null. */
export async function selfStaff(garageId: string, staffId: string) {
  const [row] = await db
    .select({ id: staff.id })
    .from(staff)
    .where(and(eq(staff.garageId, garageId), eq(staff.id, staffId), eq(staff.status, "active"), isNull(staff.deletedAt)));
  return row ?? null;
}

