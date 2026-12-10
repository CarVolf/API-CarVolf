import "server-only";
import { inArray, sql, type SQL } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";

/**
 * Which records a change may touch: always one garage, and for a person also only the branches they
 * work at (`ctx.branches`, the same list that limits what they see; Garage Admins and staff without
 * branch assignments get every branch, see session.ts). A bare garage id, used by system jobs and by
 * services called from other services, means the whole garage.
 *
 * Record loaders (`lockJob`, `lockWorkOrder`, `lockInvoice`) take this instead of a garage id, so a
 * person limited to Branch A can't change a Branch B record by sending its id (finding F-05,
 * docs/security/security-audit-report.md).
 */
export type RecordScope = string | { garage: { id: string }; branches?: readonly { id: string }[] | null };

export function scopeOf(scope: RecordScope): { garageId: string; branchIds: string[] | null } {
  if (typeof scope === "string") return { garageId: scope, branchIds: null };
  return { garageId: scope.garage.id, branchIds: scope.branches ? scope.branches.map((b) => b.id) : null };
}

/** The branch condition for a record's `branchId` column; undefined when the scope is the whole garage. */
export function inBranches(column: PgColumn, branchIds: readonly string[] | null): SQL | undefined {
  if (branchIds === null) return undefined;
  return branchIds.length > 0 ? inArray(column, [...branchIds]) : sql`false`;
}
