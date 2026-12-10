"use server";

import { eq } from "drizzle-orm";
import { db } from "../../server/db";
import { holiday, leaveRequest, staffAttendance } from "@bms-carvolf/database/schema";
import { inGarage } from "@bms-carvolf/database/scope";
import type { Tx } from "../../server/db/types";
import { logActivity } from "../../server/audit";
import { assertCan, assertGarage, ForbiddenError, type GarageContext } from "../../server/auth/session";
import { can, hasSelfAttendance } from "@bms-carvolf/authorization/access";
import { fieldErrorsFrom, type ActionResult } from "../../lib/action";
import { formatDate } from "@bms-carvolf/utils/format";
import { limitByUser, RATE_LIMITS, tooManyMessage } from "../../server/rate-limit";
import { writeSetting, SETTING_KEYS } from "../settings/settings-store";
import { attendancePerson, calendarFor, getAttendanceSettings, leaveBalances, overlappingLeave, type AttendanceStaff } from "./queries";
import { assess, atIST, dayIST, distanceLabel, distanceM, leaveDays, parseShift, timeIST, workingDays, type DayStatus } from "./rules";
import { holidaySchema, leaveSchema, markSchema, selfCheckSchema, type HolidayInput, type LeaveInput, type MarkInput, type SelfCheckInput } from "./schemas";
import { attendanceSettingsSchema, LEAVE_TYPE_LABELS, newQrToken, type AttendanceSettings, type AttendanceSettingsInput } from "./settings";
import { isUuid, GONE_RESULT } from "../../lib/validation";

const NOT_ON = "Attendance isn't switched on for this garage.";

function refused(err: unknown): ActionResult<never> {
  if (err instanceof ForbiddenError) return { ok: false, message: err.message };
  throw err;
}

/** Self-service: any staff member in a garage with the Attendance module, for their own record only. */
async function assertSelf(): Promise<GarageContext> {
  const ctx = await assertGarage();
  if (!hasSelfAttendance(ctx.access)) throw new ForbiddenError(NOT_ON);
  if (ctx.support) throw new ForbiddenError("CarVolf support doesn't record attendance in a garage.");
  return ctx;
}

type DayWrite = {
  status: DayStatus;
  checkIn: Date | null;
  checkOut: Date | null;
  source: "manager" | "self" | "leave";
  checkOutSource?: "manager" | "self" | null;
  qrVerified?: boolean;
  checkInDistanceM?: number | null;
  leaveType?: (typeof staffAttendance.$inferInsert)["leaveType"];
  leaveRequestId?: string | null;
  note?: string | null;
};

/** Insert or replace one person's day, with late and overtime worked out against their shift. */
async function writeDay(tx: Tx, ctx: GarageContext, person: AttendanceStaff, settings: AttendanceSettings, day: string, w: DayWrite) {
  const a = assess({ status: w.status, checkIn: w.checkIn, checkOut: w.checkOut }, parseShift(person.shift, settings), settings);
  const values = {
    status: a.status,
    checkIn: w.checkIn,
    checkOut: w.checkOut,
    lateMinutes: a.lateMinutes,
    overtimeMinutes: a.overtimeMinutes,
    source: w.source,
    checkOutSource: w.checkOutSource ?? null,
    qrVerified: w.qrVerified ?? false,
    checkInDistanceM: w.checkInDistanceM ?? null,
    leaveType: w.leaveType ?? null,
    leaveRequestId: w.leaveRequestId ?? null,
    note: w.note ?? null,
    markedBy: ctx.user.id,
  };
  await tx
    .insert(staffAttendance)
    .values({ garageId: ctx.garage.id, staffId: person.id, day, ...values })
    .onConflictDoUpdate({ target: [staffAttendance.staffId, staffAttendance.day], set: { ...values, updatedAt: new Date() } });
  return a;
}

async function dayRow(tx: Tx, garageId: string, staffId: string, day: string) {
  const [row] = await tx
    .select()
    .from(staffAttendance)
    .where(inGarage(staffAttendance, garageId, eq(staffAttendance.staffId, staffId), eq(staffAttendance.day, day)))
    .for("update");
  return row ?? null;
}

/* ---------- the board: a manager checks people in and out ---------- */

export async function checkInStaff(staffId: string): Promise<ActionResult> {
  let ctx;
  try {
    ctx = await assertCan("attendance", "create");
  } catch (err) {
    return refused(err);
  }
  return checkIn(ctx, staffId, { source: "manager" });
}

export async function checkOutStaff(staffId: string): Promise<ActionResult> {
  let ctx;
  try {
    ctx = await assertCan("attendance", "create");
  } catch (err) {
    return refused(err);
  }
  return checkOut(ctx, staffId, "manager");
}

async function checkIn(ctx: GarageContext, staffId: string, how: { source: "manager" | "self"; qrVerified?: boolean; distanceM?: number | null }): Promise<ActionResult> {
  const g = ctx.garage.id;
  const [person, settings] = await Promise.all([attendancePerson(g, staffId), getAttendanceSettings(g)]);
  if (!person) return { ok: false, message: "That staff member isn't in this garage." };
  const now = new Date();
  const today = dayIST(now);
  return db.transaction(async (tx) => {
    const current = await dayRow(tx, g, staffId, today);
    if (current?.checkIn) return { ok: false, message: `${person.name} checked in at ${timeIST(current.checkIn)} already.` };
    if (current && (current.status === "leave" || current.status === "holiday")) {
      return { ok: false, message: `${person.name} is on leave today. Change the day from the calendar if they came in.` };
    }
    const a = await writeDay(tx, ctx, person, settings, today, {
      status: "present",
      checkIn: now,
      checkOut: null,
      source: how.source,
      qrVerified: how.qrVerified,
      checkInDistanceM: how.distanceM,
      note: current?.note ?? null,
    });
    const late = a.lateMinutes > 0 ? ` (late by ${a.lateMinutes} min)` : "";
    await logActivity(tx, ctx, {
      action: "create",
      entityType: "staff_attendance",
      entityId: person.id,
      summary: `${person.name} checked in at ${timeIST(now)}${late}${how.source === "self" ? " (self)" : ""}`,
    });
    return { ok: true, data: undefined, message: `${person.name} checked in at ${timeIST(now)}${late}.` };
  });
}

async function checkOut(ctx: GarageContext, staffId: string, source: "manager" | "self"): Promise<ActionResult> {
  const g = ctx.garage.id;
  const [person, settings] = await Promise.all([attendancePerson(g, staffId), getAttendanceSettings(g)]);
  if (!person) return { ok: false, message: "That staff member isn't in this garage." };
  const now = new Date();
  const today = dayIST(now);
  return db.transaction(async (tx) => {
    const current = await dayRow(tx, g, staffId, today);
    if (!current?.checkIn) return { ok: false, message: `${person.name} hasn't checked in today.` };
    if (current.checkOut) return { ok: false, message: `${person.name} checked out at ${timeIST(current.checkOut)} already.` };
    const a = await writeDay(tx, ctx, person, settings, today, {
      status: current.status === "half_day" ? "half_day" : "present",
      checkIn: current.checkIn,
      checkOut: now,
      source: current.source === "leave" ? "manager" : current.source,
      checkOutSource: source,
      qrVerified: current.qrVerified,
      checkInDistanceM: current.checkInDistanceM,
      leaveType: current.leaveType,
      leaveRequestId: current.leaveRequestId,
      note: current.note,
    });
    await logActivity(tx, ctx, {
      action: "update",
      entityType: "staff_attendance",
      entityId: person.id,
      summary: `${person.name} checked out at ${timeIST(now)}${source === "self" ? " (self)" : ""}`,
    });
    const extra = a.status === "half_day" ? " Counted as a half day." : a.overtimeMinutes > 0 ? ` Overtime ${a.overtimeMinutes} min.` : "";
    return { ok: true, data: undefined, message: `${person.name} checked out at ${timeIST(now)}.${extra}` };
  });
}

/* ---------- self check-in ---------- */

/** Checks the garage QR code and the phone's distance from the garage, as the garage's settings ask. */
function verifySelf(settings: AttendanceSettings, v: { code?: string; latitude?: number | null; longitude?: number | null }) {
  let qrVerified = false;
  if (settings.requireQr) {
    if (!settings.qrToken) return { ok: false as const, message: "The garage QR code isn't set up. Ask your manager to open Attendance → Settings." };
    if (!v.code) return { ok: false as const, field: "code", message: "Scan the garage QR code or enter the code printed under it." };
    if (!v.code.includes(settings.qrToken)) return { ok: false as const, field: "code", message: "That code doesn't match this garage's QR poster. Check it and try again." };
    qrVerified = true;
  } else if (v.code && settings.qrToken && v.code.includes(settings.qrToken)) qrVerified = true;

  let distance: number | null = null;
  if (settings.latitude != null && settings.longitude != null && v.latitude != null && v.longitude != null) {
    distance = distanceM(settings.latitude, settings.longitude, v.latitude, v.longitude);
  }
  if (settings.requireLocation) {
    if (distance == null) return { ok: false as const, field: "location", message: "Share your location to check in. Allow location for this site and try again." };
    if (distance > settings.radiusM) {
      return { ok: false as const, field: "location", message: `You are ${distanceLabel(distance)} from the garage. Check in from within ${settings.radiusM} m.` };
    }
  }
  return { ok: true as const, qrVerified, distance };
}

async function selfCheck(input: SelfCheckInput, direction: "in" | "out"): Promise<ActionResult> {
  let ctx;
  try {
    ctx = await assertSelf();
  } catch (err) {
    return refused(err);
  }
  const parsed = selfCheckSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the code and try again.", fieldErrors: fieldErrorsFrom(parsed.error) };
  const rl = await limitByUser("attendance-self", ctx.user.id, RATE_LIMITS.attendanceSelfUser);
  if (!rl.allowed) return { ok: false, message: tooManyMessage(rl.retryAfter) };
  const settings = await getAttendanceSettings(ctx.garage.id);
  const check = verifySelf(settings, parsed.data);
  if (!check.ok) return { ok: false, message: check.message, fieldErrors: check.field ? { [check.field]: [check.message] } : undefined };
  return direction === "in"
    ? checkIn(ctx, ctx.staff.id, { source: "self", qrVerified: check.qrVerified, distanceM: check.distance })
    : checkOut(ctx, ctx.staff.id, "self");
}

export async function selfCheckIn(input: SelfCheckInput): Promise<ActionResult> {
  return selfCheck(input, "in");
}

export async function selfCheckOut(input: SelfCheckInput): Promise<ActionResult> {
  return selfCheck(input, "out");
}

/* ---------- marking and correcting a day ---------- */

export async function markAttendance(input: MarkInput): Promise<ActionResult> {
  let ctx;
  try {
    ctx = await assertCan("attendance", "create");
  } catch (err) {
    return refused(err);
  }
  const parsed = markSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error) };
  const v = parsed.data;
  const g = ctx.garage.id;
  const today = dayIST(new Date());
  if (v.day > today && v.status !== "leave") return { ok: false, message: "Only leave can be marked ahead. Mark the day once it comes.", fieldErrors: { day: ["Choose today or an earlier date."] } };
  const [person, settings] = await Promise.all([attendancePerson(g, v.staffId), getAttendanceSettings(g)]);
  if (!person) return { ok: false, message: "That staff member isn't in this garage." };
  if (person.joiningDate && v.day < person.joiningDate) return { ok: false, message: `${person.name} joined on ${formatDate(person.joiningDate)}.`, fieldErrors: { day: ["Choose a date after they joined."] } };

  const timed = v.status === "present" || v.status === "half_day";
  const checkIn = timed && v.checkIn ? atIST(v.day, v.checkIn) : null;
  let checkOut = timed && v.checkOut ? atIST(v.day, v.checkOut) : null;
  // A check-out earlier than the check-in is the next morning (night shift).
  if (checkIn && checkOut && checkOut <= checkIn) checkOut = new Date(checkOut.getTime() + 86_400_000);
  if (checkOut && checkOut > new Date()) return { ok: false, message: "The check-out time hasn't come yet.", fieldErrors: { checkOut: ["Leave it empty until they check out."] } };
  if (checkIn && checkIn > new Date()) return { ok: false, message: "The check-in time hasn't come yet.", fieldErrors: { checkIn: ["Choose a time that has passed."] } };

  return db.transaction(async (tx) => {
    const current = await dayRow(tx, g, person.id, v.day);
    if (current && !can(ctx.access, "attendance", "edit")) return { ok: false, message: "Changing a recorded day needs the attendance edit right." };
    const a = await writeDay(tx, ctx, person, settings, v.day, {
      status: v.status,
      checkIn,
      checkOut,
      source: "manager",
      checkOutSource: checkOut ? "manager" : null,
      leaveType: v.status === "leave" && v.leaveType ? v.leaveType : null,
      note: v.note || null,
    });
    await logActivity(tx, ctx, {
      action: current ? "update" : "create",
      entityType: "staff_attendance",
      entityId: person.id,
      summary: `Marked ${person.name} ${a.status.replace("_", " ")} on ${formatDate(v.day)}`,
      before: current ? { status: current.status, checkIn: current.checkIn, checkOut: current.checkOut, leaveType: current.leaveType } : undefined,
      after: { status: a.status, checkIn, checkOut, leaveType: v.leaveType || null },
    });
    return { ok: true, data: undefined, message: `${person.name}: ${formatDate(v.day)} saved.` };
  });
}

export async function clearAttendance(staffId: string, day: string): Promise<ActionResult> {
  let ctx;
  try {
    ctx = await assertCan("attendance", "delete");
  } catch (err) {
    return refused(err);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return { ok: false, message: "Choose a date." };
  const g = ctx.garage.id;
  const person = await attendancePerson(g, staffId);
  if (!person) return { ok: false, message: "That staff member isn't in this garage." };
  return db.transaction(async (tx) => {
    const current = await dayRow(tx, g, staffId, day);
    if (!current) return { ok: false, message: "Nothing is recorded for that day." };
    if (current.leaveRequestId) return { ok: false, message: "This day is from an approved leave. Cancel the leave request instead." };
    await tx.delete(staffAttendance).where(inGarage(staffAttendance, g, eq(staffAttendance.id, current.id)));
    await logActivity(tx, ctx, {
      action: "delete",
      entityType: "staff_attendance",
      entityId: person.id,
      summary: `Cleared ${person.name}'s attendance for ${formatDate(day)}`,
      before: { status: current.status, checkIn: current.checkIn, checkOut: current.checkOut },
    });
    return { ok: true, data: undefined, message: `${formatDate(day)} cleared for ${person.name}.` };
  });
}

/* ---------- leave ---------- */

export async function applyLeave(input: LeaveInput): Promise<ActionResult<{ id: string }>> {
  const parsed = leaveSchema.safeParse(input);
  let ctx;
  try {
    const forOther = parsed.success && parsed.data.staffId;
    ctx = await assertSelf();
    if (forOther && parsed.data.staffId !== ctx.staff.id && !can(ctx.access, "attendance", "create")) throw new ForbiddenError("Applying for someone else needs the attendance create right.");
  } catch (err) {
    return refused(err);
  }
  if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error) };
  const v = parsed.data;
  const g = ctx.garage.id;
  const staffId = v.staffId || ctx.staff.id;
  const [person, settings] = await Promise.all([attendancePerson(g, staffId), getAttendanceSettings(g)]);
  if (!person) return { ok: false, message: "That staff member isn't in this garage." };
  const cal = await calendarFor(g, settings, dayIST(new Date()), v.fromDay, v.toDay);
  const days = leaveDays(v.fromDay, v.toDay, v.halfDay, cal);
  if (days === 0) return { ok: false, message: "Those dates are all week offs or holidays.", fieldErrors: { fromDay: ["Choose working days."] } };

  if (v.type !== "unpaid") {
    const year = Number(v.fromDay.slice(0, 4));
    const balances = await leaveBalances(g, staffId, year, settings, (r) => leaveDays(r.fromDay, r.toDay, r.halfDay, cal));
    const b = balances.find((x) => x.type === v.type)!;
    const left = (b.quota ?? 0) - b.used - b.pending;
    if (days > left) {
      const msg = `Not enough ${LEAVE_TYPE_LABELS[v.type]}: ${Math.max(0, left)} day${left === 1 ? "" : "s"} left${b.pending ? ` after pending requests` : ""}, ${days} asked for.`;
      return { ok: false, message: msg, fieldErrors: { type: [msg] } };
    }
  }

  return db.transaction(async (tx) => {
    const overlap = await overlappingLeave(g, staffId, v.fromDay, v.toDay, tx);
    if (overlap.length) return { ok: false as const, message: "A pending or approved leave already covers some of these dates.", fieldErrors: { fromDay: ["Choose dates without another leave."] } };
    const [row] = await tx
      .insert(leaveRequest)
      .values({ garageId: g, staffId, type: v.type, fromDay: v.fromDay, toDay: v.toDay, halfDay: v.halfDay, reason: v.reason, appliedBy: ctx.user.id })
      .returning({ id: leaveRequest.id });
    await logActivity(tx, ctx, {
      action: "create",
      entityType: "leave_request",
      entityId: row!.id,
      summary: `${LEAVE_TYPE_LABELS[v.type]} for ${person.name}, ${formatDate(v.fromDay)}${v.toDay !== v.fromDay ? ` to ${formatDate(v.toDay)}` : ""} (${days} day${days === 1 ? "" : "s"})`,
    });
    return { ok: true as const, data: { id: row!.id }, message: `Leave request sent for ${days} day${days === 1 ? "" : "s"}.` };
  });
}

async function lockLeave(tx: Tx, garageId: string, id: string) {
  const [row] = await tx.select().from(leaveRequest).where(inGarage(leaveRequest, garageId, eq(leaveRequest.id, id))).for("update");
  return row ?? null;
}

export async function decideLeave(id: string, decision: "approved" | "rejected"): Promise<ActionResult> {
  if (!isUuid(id)) return GONE_RESULT;
  let ctx;
  try {
    ctx = await assertCan("attendance", "edit");
  } catch (err) {
    return refused(err);
  }
  if (decision !== "approved" && decision !== "rejected") return { ok: false, message: "Choose Approve or Reject." };
  const g = ctx.garage.id;
  const settings = await getAttendanceSettings(g);
  return db.transaction(async (tx) => {
    const req = await lockLeave(tx, g, id);
    if (!req) return { ok: false, message: "That leave request no longer exists." };
    if (req.status !== "pending") return { ok: false, message: `This request is already ${req.status}.` };
    // Approving your own leave needs the attendance settings right (the owner of a small garage).
    if (req.staffId === ctx.staff.id && !can(ctx.access, "attendance", "settings")) return { ok: false, message: "Someone else has to decide on your own leave." };
    const person = await attendancePerson(g, req.staffId, tx);
    if (!person) return { ok: false, message: "That staff member isn't in this garage." };

    let written = 0;
    if (decision === "approved") {
      const cal = await calendarFor(g, settings, dayIST(new Date()), req.fromDay, req.toDay, tx);
      for (const day of workingDays(req.fromDay, req.toDay, cal)) {
        const current = await dayRow(tx, g, req.staffId, day);
        // A day they actually worked stays as worked.
        if (current?.checkIn) continue;
        await writeDay(tx, ctx, person, settings, day, {
          status: req.halfDay ? "half_day" : "leave",
          checkIn: null,
          checkOut: null,
          source: "leave",
          leaveType: req.type,
          leaveRequestId: req.id,
        });
        written++;
      }
    }
    await tx.update(leaveRequest).set({ status: decision, decidedBy: ctx.user.id, decidedAt: new Date() }).where(inGarage(leaveRequest, g, eq(leaveRequest.id, req.id)));
    await logActivity(tx, ctx, {
      action: decision === "approved" ? "approve" : "reject",
      entityType: "leave_request",
      entityId: req.id,
      summary: `${decision === "approved" ? "Approved" : "Rejected"} ${LEAVE_TYPE_LABELS[req.type]} for ${person.name}, ${formatDate(req.fromDay)}${req.toDay !== req.fromDay ? ` to ${formatDate(req.toDay)}` : ""}`,
    });
    return {
      ok: true,
      data: undefined,
      message: decision === "approved" ? `Leave approved for ${person.name}${written ? `; ${written} day${written === 1 ? "" : "s"} marked on the register` : ""}.` : `Leave rejected for ${person.name}.`,
    };
  });
}

/**
 * Cancel a request. People cancel their own pending requests, or approved ones that haven't
 * started; the attendance edit right cancels any pending or approved request. Days written by an
 * approved request are taken off the register.
 */
export async function cancelLeave(id: string): Promise<ActionResult> {
  if (!isUuid(id)) return GONE_RESULT;
  let ctx;
  try {
    ctx = await assertSelf();
  } catch (err) {
    return refused(err);
  }
  const g = ctx.garage.id;
  const manager = can(ctx.access, "attendance", "edit");
  const today = dayIST(new Date());
  return db.transaction(async (tx) => {
    const req = await lockLeave(tx, g, id);
    if (!req) return { ok: false, message: "That leave request no longer exists." };
    const own = req.staffId === ctx.staff.id;
    if (!own && !manager) return { ok: false, message: "You can cancel only your own leave requests." };
    if (req.status !== "pending" && req.status !== "approved") return { ok: false, message: `This request is already ${req.status}.` };
    if (!manager && req.status === "approved" && req.fromDay <= today) return { ok: false, message: "This leave has started. Ask your manager to change it." };
    await tx.delete(staffAttendance).where(inGarage(staffAttendance, g, eq(staffAttendance.leaveRequestId, req.id)));
    await tx.update(leaveRequest).set({ status: "cancelled", decidedBy: ctx.user.id, decidedAt: new Date() }).where(inGarage(leaveRequest, g, eq(leaveRequest.id, req.id)));
    await logActivity(tx, ctx, {
      action: "status_change",
      entityType: "leave_request",
      entityId: req.id,
      summary: `Cancelled ${LEAVE_TYPE_LABELS[req.type]} from ${formatDate(req.fromDay)}${own ? " (own request)" : ""}`,
    });
    return { ok: true, data: undefined, message: "Leave request cancelled." };
  });
}

/* ---------- settings ---------- */

export async function saveAttendanceSettings(input: AttendanceSettingsInput): Promise<ActionResult> {
  let ctx;
  try {
    ctx = await assertCan("attendance", "settings");
  } catch (err) {
    return refused(err);
  }
  const parsed = attendanceSettingsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error) };
  const g = ctx.garage.id;
  return db.transaction(async (tx) => {
    const before = await getAttendanceSettings(g, tx);
    const value: AttendanceSettings = { ...parsed.data, weekOff: [...new Set(parsed.data.weekOff)].sort(), qrToken: before.qrToken ?? newQrToken() };
    await writeSetting(tx, g, SETTING_KEYS.attendance, value, ctx.user.id);
    // The QR code stays out of the activity log.
    const rulesOf = (s: AttendanceSettings) => ({ ...s, qrToken: undefined });
    await logActivity(tx, ctx, { action: "update", entityType: "garage_setting", entityId: SETTING_KEYS.attendance, summary: "Updated attendance rules", before: rulesOf(before), after: rulesOf(value) });
    return { ok: true, data: undefined, message: "Attendance rules saved." };
  });
}

/** A new code for the garage QR poster. Printed posters with the old code stop working. */
export async function regenerateQrCode(): Promise<ActionResult> {
  let ctx;
  try {
    ctx = await assertCan("attendance", "settings");
  } catch (err) {
    return refused(err);
  }
  const g = ctx.garage.id;
  return db.transaction(async (tx) => {
    const current = await getAttendanceSettings(g, tx);
    await writeSetting(tx, g, SETTING_KEYS.attendance, { ...current, qrToken: newQrToken() }, ctx.user.id);
    await logActivity(tx, ctx, { action: "update", entityType: "garage_setting", entityId: SETTING_KEYS.attendance, summary: current.qrToken ? "Replaced the attendance QR code" : "Created the attendance QR code" });
    return { ok: true, data: undefined, message: current.qrToken ? "New code ready. Print the poster again; the old one no longer works." : "Garage QR code ready to print." };
  });
}

export async function addHoliday(input: HolidayInput): Promise<ActionResult> {
  let ctx;
  try {
    ctx = await assertCan("attendance", "settings");
  } catch (err) {
    return refused(err);
  }
  const parsed = holidaySchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error) };
  const v = parsed.data;
  const g = ctx.garage.id;
  return db.transaction(async (tx) => {
    const [existing] = await tx.select({ id: holiday.id, name: holiday.name }).from(holiday).where(inGarage(holiday, g, eq(holiday.day, v.day)));
    if (existing) return { ok: false, message: `${formatDate(v.day)} is already a holiday (${existing.name}).`, fieldErrors: { day: ["Choose another date."] } };
    const [row] = await tx.insert(holiday).values({ garageId: g, day: v.day, name: v.name }).returning({ id: holiday.id });
    await logActivity(tx, ctx, { action: "create", entityType: "holiday", entityId: row!.id, summary: `Added holiday ${v.name} on ${formatDate(v.day)}` });
    return { ok: true, data: undefined, message: `${v.name} added.` };
  });
}

export async function removeHoliday(id: string): Promise<ActionResult> {
  if (!isUuid(id)) return GONE_RESULT;
  let ctx;
  try {
    ctx = await assertCan("attendance", "settings");
  } catch (err) {
    return refused(err);
  }
  const g = ctx.garage.id;
  return db.transaction(async (tx) => {
    const [row] = await tx.delete(holiday).where(inGarage(holiday, g, eq(holiday.id, id))).returning({ id: holiday.id, name: holiday.name, day: holiday.day });
    if (!row) return { ok: false, message: "That holiday no longer exists." };
    await logActivity(tx, ctx, { action: "delete", entityType: "holiday", entityId: row.id, summary: `Removed holiday ${row.name} on ${formatDate(row.day)}` });
    return { ok: true, data: undefined, message: `${row.name} removed.` };
  });
}
