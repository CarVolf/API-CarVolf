import { sql } from "drizzle-orm";

/*
 * Plan staff limits count the garage's team, not its Garage Admins: a Free plan with 5 staff
 * means 5 people besides the admin(s).
 */
export const GARAGE_ADMIN_ROLE = "garage_admin";

/** Does someone with this role (active) count toward the plan's staff limit? */
export const countsTowardStaffLimit = (roleKey: string | null | undefined) => roleKey !== GARAGE_ADMIN_ROLE;

/** SQL condition on the staff table: not a Garage Admin. Outer column fully qualified (see CLAUDE.md). */
export const notGarageAdmin = sql`not exists (select 1 from role r where r.id = "staff"."role_id" and r.key = ${GARAGE_ADMIN_ROLE})`;
