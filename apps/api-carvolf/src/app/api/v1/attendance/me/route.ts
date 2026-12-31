import { apiRoute, ok } from "@bms-carvolf/core/server/api/handler";
import { myAttendance } from "@bms-carvolf/core/features/attendance/api";

/**
 * GET /api/v1/attendance/me?month=YYYY-MM: the signed-in person's own month and today's check-in, as the
 * web's My Attendance. For anyone in a garage with the Attendance module; 403 without it. A missing or
 * malformed month means this month (India time).
 */
export const GET = apiRoute(async (request) => ok(await myAttendance(new URL(request.url).searchParams.get("month"))));
