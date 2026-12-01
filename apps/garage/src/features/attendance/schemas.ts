import { z } from "zod";
import { LEAVE_TYPES } from "./settings";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date.");
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Choose a time.");
const uuid = z.string().uuid("Choose a staff member.");

export const MARK_STATUSES = ["present", "half_day", "absent", "leave"] as const;
export type MarkStatus = (typeof MARK_STATUSES)[number];
export const MARK_STATUS_LABELS: Record<MarkStatus, string> = { present: "Present", half_day: "Half Day", absent: "Absent", leave: "On Leave" };

/** A manager marking or correcting one person's day. */
export const markSchema = z
  .object({
    staffId: uuid,
    day,
    status: z.enum(MARK_STATUSES),
    checkIn: z.union([time, z.literal("")]).optional(),
    checkOut: z.union([time, z.literal("")]).optional(),
    leaveType: z.union([z.enum(LEAVE_TYPES), z.literal("")]).optional(),
    note: z.string().trim().max(200, "Keep the note under 200 characters.").optional(),
  })
  .superRefine((v, ctx) => {
    const timed = v.status === "present" || v.status === "half_day";
    if (timed && !v.checkIn) ctx.addIssue({ code: "custom", path: ["checkIn"], message: "Enter a check-in time." });
    if (v.status === "leave" && !v.leaveType) ctx.addIssue({ code: "custom", path: ["leaveType"], message: "Choose a leave type." });
  });
export type MarkInput = z.input<typeof markSchema>;

/** Self check-in and check-out: the code from the garage QR and, when asked for, the phone's location. */
export const selfCheckSchema = z.object({
  code: z.string().trim().toUpperCase().max(40).optional(),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
});
export type SelfCheckInput = z.input<typeof selfCheckSchema>;

export const leaveSchema = z
  .object({
    /** Empty for the signed-in person's own request. */
    staffId: z.union([uuid, z.literal("")]).optional(),
    type: z.enum(LEAVE_TYPES, { message: "Choose a leave type." }),
    fromDay: day,
    toDay: day,
    halfDay: z.boolean(),
    reason: z.string().trim().min(3, "Enter a reason.").max(300, "Keep the reason under 300 characters."),
  })
  .superRefine((v, ctx) => {
    if (v.toDay < v.fromDay) ctx.addIssue({ code: "custom", path: ["toDay"], message: "The end date is before the start date." });
    if (v.halfDay && v.toDay !== v.fromDay) ctx.addIssue({ code: "custom", path: ["halfDay"], message: "A half day is one date. Set the same From and To date." });
    if (v.fromDay.slice(0, 4) !== v.toDay.slice(0, 4)) ctx.addIssue({ code: "custom", path: ["toDay"], message: "Apply for each year separately." });
  });
export type LeaveInput = z.input<typeof leaveSchema>;

export const holidaySchema = z.object({
  day,
  name: z.string().trim().min(2, "Enter the holiday name.").max(60, "Keep the name under 60 characters."),
});
export type HolidayInput = z.input<typeof holidaySchema>;
