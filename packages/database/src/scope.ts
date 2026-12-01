import "server-only";
import { and, eq, isNull, type SQL } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";

/**
 * Tenant filter helpers. Every query on a garage-owned table goes through one of these
 * (or an explicit eq on garage_id) so a missing filter is visible in review.
 */
export function inGarage(table: { garageId: PgColumn }, garageId: string, ...more: (SQL | undefined)[]): SQL {
  return and(eq(table.garageId, garageId), ...more)!;
}

/** Same, excluding archived rows. */
export function liveInGarage(table: { garageId: PgColumn; deletedAt: PgColumn }, garageId: string, ...more: (SQL | undefined)[]): SQL {
  return and(eq(table.garageId, garageId), isNull(table.deletedAt), ...more)!;
}
