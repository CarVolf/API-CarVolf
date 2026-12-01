import { z } from "zod";

/*
 * Attendance rules a garage sets in Attendance → Settings, stored as garage_setting "attendance".
 * Pure: shared by the server (check-in maths) and the settings form.
 */

export const LEAVE_TYPES = ["casual", "sick", "earned", "unpaid"] as const;
export type LeaveType = (typeof LEAVE_TYPES)[number];
export const LEAVE_TYPE_LABELS: Record<LeaveType, string> = {
  casual: "Casual Leave",
  sick: "Sick Leave",
  earned: "Earned Leave",
  unpaid: "Unpaid Leave",
};
/** Leave types with a yearly quota; unpaid leave has none. */
export const PAID_LEAVE_TYPES = ["casual", "sick", "earned"] as const;
export type PaidLeaveType = (typeof PAID_LEAVE_TYPES)[number];

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Choose a time.");
const int = (min: number, max: number, what: string) =>
  z.coerce.number({ message: `Enter ${what}.` }).int(`Enter whole ${what}.`).min(min, `${min} is the lowest.`).max(max, `${max} is the highest.`);
const coord = (min: number, max: number) =>
  z.union([z.literal(""), z.null(), z.coerce.number().min(min, "Check the value.").max(max, "Check the value.")]).transform((v) => (v === "" || v == null ? null : v));

export const attendanceSettingsSchema = z
  .object({
    weekOff: z.array(z.coerce.number().int().min(0).max(6)).max(6, "Leave at least one working day."),
    shiftStart: hhmm,
    shiftEnd: hhmm,
    graceMinutes: int(0, 240, "minutes"),
    halfDayMinutes: int(0, 720, "minutes"),
    overtimeAfterMinutes: int(0, 600, "minutes"),
    requireQr: z.boolean(),
    requireLocation: z.boolean(),
    latitude: coord(-90, 90),
    longitude: coord(-180, 180),
    radiusM: int(50, 5000, "metres"),
    leaveQuota: z.object({ casual: int(0, 365, "days"), sick: int(0, 365, "days"), earned: int(0, 365, "days") }),
  })
  .superRefine((v, ctx) => {
    if (v.requireLocation && (v.latitude == null || v.longitude == null)) {
      ctx.addIssue({ code: "custom", path: ["latitude"], message: "Set the garage location, or turn off the location check." });
    }
    if ((v.latitude == null) !== (v.longitude == null)) ctx.addIssue({ code: "custom", path: ["longitude"], message: "Enter both latitude and longitude." });
  });

export type AttendanceSettingsInput = z.input<typeof attendanceSettingsSchema>;
export type AttendanceRules = z.output<typeof attendanceSettingsSchema>;
/** The stored value: the rules plus the code printed on the garage QR poster. */
export type AttendanceSettings = AttendanceRules & { qrToken: string | null };

export const ATTENDANCE_DEFAULTS: AttendanceSettings = {
  weekOff: [0],
  shiftStart: "09:00",
  shiftEnd: "18:00",
  graceMinutes: 15,
  halfDayMinutes: 270,
  overtimeAfterMinutes: 30,
  requireQr: true,
  requireLocation: false,
  latitude: null,
  longitude: null,
  radiusM: 200,
  leaveQuota: { casual: 12, sick: 12, earned: 15 },
  qrToken: null,
};

/** A stored value of any age, field by field: anything missing or broken falls back to the default. */
export function parseAttendanceSettings(raw: unknown): AttendanceSettings {
  const src = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const out: AttendanceSettings = { ...ATTENDANCE_DEFAULTS, leaveQuota: { ...ATTENDANCE_DEFAULTS.leaveQuota } };
  const shape = attendanceSettingsSchema.shape;
  for (const key of Object.keys(shape) as (keyof typeof shape)[]) {
    if (!(key in src)) continue;
    const parsed = shape[key].safeParse(src[key]);
    if (parsed.success) (out as Record<string, unknown>)[key] = parsed.data;
  }
  if (typeof src.qrToken === "string" && /^[A-Z0-9]{6,12}$/.test(src.qrToken)) out.qrToken = src.qrToken;
  return out;
}

/** The code on the garage QR poster: 8 characters without look-alikes (0/O, 1/I). */
export function newQrToken(random: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from(random(8), (b) => alphabet[b % alphabet.length]).join("");
}
