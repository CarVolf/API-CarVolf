/**
 * CarVolf support mode (a Super Admin working inside a garage via Open Garage). Kept out of
 * src/server/auth/session.ts so services can use it without pulling in the session layer.
 */

/**
 * Stands in for a staff id while a Super Admin works in a garage they aren't staff of. It never
 * matches a real staff row, so "my jobs" filters and pickers find nothing; anything that would
 * store a staff id stores null instead (see actingStaffId).
 */
export const SUPPORT_STAFF_ID = "00000000-0000-0000-0000-000000000000";

/** The staff id to store as "done by" (prepared by, inspector…): null for CarVolf support. */
export function actingStaffId(ctx: { staff: { id: string } | null }): string | null {
  return !ctx.staff || ctx.staff.id === SUPPORT_STAFF_ID ? null : ctx.staff.id;
}
