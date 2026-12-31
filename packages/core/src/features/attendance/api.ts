import "server-only";
import { hasSelfAttendance } from "@bms-carvolf/authorization/access";
import { ApiError } from "../../server/api/handler";
import { assertGarage, ForbiddenError } from "../../server/auth/session";
import { attendancePerson, calendarFor, getAttendanceSettings, recordsBetween } from "./queries";
import { dayIST, dayKind, monthDays, monthParam, parseShift, summarize, workedMinutes } from "./rules";
import type { SelfCheckInput } from "./schemas";

/*
 * GET /api/v1/attendance/me: the web's My Attendance for the mobile app, built from the same queries
 * and rules. Always the signed-in person's own record: nothing in the request can name someone else.
 * Never returns the poster's code or the garage's coordinates, only whether they are asked for.
 */
export async function myAttendance(requestedMonth: string | null, now = new Date()) {
  const ctx = await assertGarage();
  if (!hasSelfAttendance(ctx.access)) throw new ForbiddenError("Attendance isn't switched on for this garage.");
  const g = ctx.garage.id;
  const person = ctx.support ? null : await attendancePerson(g, ctx.staff.id);
  if (!person) throw new ApiError(404, "not_found", "There's no staff record to keep attendance for.");

  const today = dayIST(now);
  const month = monthParam(requestedMonth, today);
  const days = monthDays(month);
  const from = days[0]!;
  const to = days[days.length - 1]!;
  const [settings, records, todayRecords] = await Promise.all([
    getAttendanceSettings(g),
    recordsBetween(g, from, to, person.id),
    recordsBetween(g, today, today, person.id),
  ]);
  const [cal, todayCal] = await Promise.all([calendarFor(g, settings, today, from, to), calendarFor(g, settings, today, today, today)]);

  const rec = todayRecords[0];
  const kind = dayKind(rec, today, todayCal, person.joiningDate);
  const mine = new Map(records.map((r) => [r.day, r]));
  return {
    name: person.name,
    employeeCode: person.employeeCode,
    month,
    today: {
      day: today,
      kind,
      holiday: todayCal.holidays.get(today) ?? null,
      leaveType: rec?.leaveType ?? null,
      shift: parseShift(person.shift, settings).label,
      checkIn: rec?.checkIn?.toISOString() ?? null,
      checkOut: rec?.checkOut?.toISOString() ?? null,
      workedMinutes: workedMinutes(rec?.checkIn, rec?.checkOut ?? now),
      lateMinutes: rec?.lateMinutes ?? 0,
      next: rec?.checkOut ? "done" : rec?.checkIn ? "out" : kind === "leave" ? "on_leave" : "in",
      requireQr: settings.requireQr,
      requireLocation: settings.requireLocation,
      qrReady: Boolean(settings.qrToken),
    },
    days: days.map((day) => {
      const r = mine.get(day);
      return {
        day,
        kind: dayKind(r, day, cal, person.joiningDate),
        holiday: cal.holidays.get(day) ?? null,
        leaveType: r?.leaveType ?? null,
        checkIn: r?.checkIn?.toISOString() ?? null,
        checkOut: r?.checkOut?.toISOString() ?? null,
        workedMinutes: workedMinutes(r?.checkIn, r?.checkOut),
        lateMinutes: r?.lateMinutes ?? 0,
        overtimeMinutes: r?.overtimeMinutes ?? 0,
      };
    }),
    summary: summarize(mine, days, cal, person.joiningDate),
  };
}

/** The body of a check-in or check-out: only the known fields; selfCheckSchema checks them. */
export function selfCheckBody(body: Record<string, unknown>): SelfCheckInput {
  return { code: body.code, latitude: body.latitude, longitude: body.longitude } as SelfCheckInput;
}
