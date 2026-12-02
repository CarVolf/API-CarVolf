"use server";

import { and, ne, sql } from "drizzle-orm";
import { facilityMaster } from "@bms-carvolf/database/schema";
import type { Tx } from "@/server/db/types";
import { assertPlatform } from "@/server/auth/session";
import { fieldErrorsFrom, type ActionResult } from "@/lib/action";
import { deleteMaster, plural, refused, saveMaster, UUID_RE } from "./server";
import { facilitySchema, type FacilityInput } from "./schemas";

/*
 * Facility Master: Super Admins only. Branches store facility names, so a rename is carried
 * into every branch that lists it, and a delete takes it off every branch.
 */

/** Rewrite one name in every branch's facility list; `to` null removes it. Returns branches changed. */
async function rewriteBranches(tx: Tx, from: string, to: string | null): Promise<number> {
  // tenant-scope: console change to every garage's branch facility list, by facility name.
  const res = await tx.execute(sql`
    update branch set details = jsonb_set(details, '{facilities}', coalesce((
      select jsonb_agg(${to === null ? sql`f` : sql`case when f = ${from} then ${to} else f end`})
      from jsonb_array_elements_text(details->'facilities') f
      ${to === null ? sql`where f <> ${from}` : sql``}
    ), '[]'::jsonb))
    where coalesce(details->'facilities', '[]'::jsonb) ? ${from}`);
  return res.rowCount ?? 0;
}

export async function saveFacility(id: string | null, input: FacilityInput): Promise<ActionResult<{ id: string }>> {
  let ctx;
  try {
    ctx = await assertPlatform("service_master", { superAdmin: true });
  } catch (err) {
    return refused(err);
  }
  const parsed = facilitySchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error) };
  const v = parsed.data;
  let oldName: string | null = null;
  return saveMaster(ctx, {
    table: facilityMaster,
    entityType: "facility_master",
    noun: "facility",
    id,
    values: id ? v : { ...v, sortOrder: sql`(select coalesce(max(${facilityMaster.sortOrder}) + 1, 0) from ${facilityMaster})` },
    audit: v,
    label: v.name,
    conflict: async (tx) => {
      if (id && UUID_RE.test(id)) {
        const [row] = await tx.execute<{ name: string }>(sql`select name from facility_master where id = ${id}`).then((r) => r.rows);
        oldName = row?.name ?? null;
      }
      const [dup] = await tx
        .select({ id: facilityMaster.id })
        .from(facilityMaster)
        .where(and(sql`lower(${facilityMaster.name}) = lower(${v.name})`, id && UUID_RE.test(id) ? ne(facilityMaster.id, id) : undefined))
        .limit(1);
      return dup ? { name: [`${v.name} is already in the list.`] } : null;
    },
    children: async (tx) => {
      if (!oldName || oldName === v.name) return null;
      const n = await rewriteBranches(tx, oldName, v.name);
      return n ? { branchesRenamed: n } : null;
    },
  });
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
      const n = row ? await rewriteBranches(tx, row.name, null) : 0;
      return n ? `(taken off ${plural(n, "branch", "branches")})` : "";
    },
  });
}
