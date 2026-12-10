import "server-only";
import { asc, sql } from "drizzle-orm";
import { db } from "../../../server/db";
import { facilityMaster } from "@bms-carvolf/database/schema";
import { requirePlatform } from "../../../server/auth/session";

export type FacilityRow = { id: string; name: string; branches: number };

// Branches (any garage) that list the facility. Outer column fully qualified (see vehicle-queries.ts).
const branchesWith = sql<number>`(select count(*)::int from branch b where b.deleted_at is null and coalesce(b.details->'facilities', '[]'::jsonb) ? "facility_master"."name")`;

/** Master DB → Facility Master. */
export async function listFacilities(): Promise<FacilityRow[]> {
  await requirePlatform("service_master");
  // tenant-scope: platform list; counts branches across garages without reading them.
  return db
    .select({ id: facilityMaster.id, name: facilityMaster.name, branches: branchesWith })
    .from(facilityMaster)
    .orderBy(asc(facilityMaster.sortOrder), asc(facilityMaster.name));
}

/** The names garages tick on a branch's Facilities tab, in the master's order. */
export async function facilityNames(): Promise<string[]> {
  const rows = await db.select({ name: facilityMaster.name }).from(facilityMaster).orderBy(asc(facilityMaster.sortOrder), asc(facilityMaster.name));
  return rows.map((r) => r.name);
}
