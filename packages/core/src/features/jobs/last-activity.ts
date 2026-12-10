import { sql, type SQL } from "drizzle-orm";

/*
 * When someone last did something on a visit: the job row's own update or its latest job event
 * (stage moves, QC, invoice, payment, gate pass all write one). Every step's list sorts by it,
 * newest first, so the vehicle just worked on is at the top. For queries that join "job" under
 * its own name; outer columns are fully qualified (see CLAUDE.md).
 */
export const jobLastActivity = sql<Date>`greatest("job"."updated_at", coalesce((select max(je."created_at") from "job_event" je where je."job_id" = "job"."id" and je."garage_id" = "job"."garage_id"), "job"."updated_at"))`;

/** Newest first by the visit's last action, or by a later change on the step's own record. */
export function byLastActivity(...ownUpdatedAt: SQL[]): SQL {
  const all = [jobLastActivity, ...ownUpdatedAt];
  return sql`greatest(${sql.join(all, sql`, `)}) desc`;
}
