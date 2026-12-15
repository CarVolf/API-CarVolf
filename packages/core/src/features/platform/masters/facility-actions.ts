"use server";

import { sql } from "drizzle-orm";
import { facilityMaster } from "@bms-carvolf/database/schema";
import { assertPlatform } from "../../../server/auth/session";
import { fieldErrorsFrom, type ActionResult } from "../../../lib/action";
import { deleteMaster, plural, refused, saveMaster } from "./server";
import { facilitySpec, rewriteBranchFacilities } from "./master-specs";
import { facilitySchema, type FacilityInput } from "./schemas";

/*
 * Facility Master: Super Admins only. Branches store facility names, so a rename is carried
 * into every branch that lists it, and a delete takes it off every branch.
 */


export async function saveFacility(id: string | null, input: FacilityInput): Promise<ActionResult<{ id: string }>> {
  let ctx;
  try {
    ctx = await assertPlatform("service_master", { superAdmin: true });
  } catch (err) {
    return refused(err);
  }
  const parsed = facilitySchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error) };
  return saveMaster(ctx, facilitySpec(id, parsed.data));
}

export async function deleteFacility(id: string): Promise<ActionResult> {
  let ctx;
  try {
    ctx = await assertPlatform("service_master", { superAdmin: true });
  } catch (err) {
    return refused(err);
  }
  return deleteMaster(ctx, {
    table: facilityMaster,
    entityType: "facility_master",
    noun: "facility",
    id,
    label: (r) => String(r.name),
    inUse: async () => null,
    children: async (tx) => {
      const [row] = await tx.execute<{ name: string }>(sql`select name from facility_master where id = ${id}`).then((r) => r.rows);
      const n = row ? await rewriteBranchFacilities(tx, row.name, null) : 0;
      return n ? `(taken off ${plural(n, "branch", "branches")})` : "";
    },
  });
}
