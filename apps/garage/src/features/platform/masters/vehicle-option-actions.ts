"use server";

import { and, eq, ne, or, sql } from "drizzle-orm";
import { assertPlatform } from "@/server/auth/session";
import { fieldErrorsFrom, type ActionResult } from "@/lib/action";
import { countOf, deleteMaster, MASTER_TAGS, plural, refused, saveMaster, UUID_RE } from "./server";
import { optionCodeFrom, VEHICLE_OPTION_KINDS, vehicleOptionSchema, type VehicleOptionInput, type VehicleOptionKind } from "./schemas";
import { OPTION_LISTS } from "./vehicle-option-tables";

/*
 * Fuel types, transmissions and segments: Super Admins only, since every garage's vehicle form
 * reads them. The code is made from the name when the option is added and never changes, so a
 * rename only changes what screens show. Deleting is only for unused options; set others Inactive.
 */

const isKind = (k: string): k is VehicleOptionKind => (VEHICLE_OPTION_KINDS as readonly string[]).includes(k);

export async function saveVehicleOption(kind: VehicleOptionKind, id: string | null, input: VehicleOptionInput): Promise<ActionResult<{ id: string }>> {
  let ctx;
  try {
    ctx = await assertPlatform("vehicle_master", { superAdmin: true });
  } catch (err) {
    return refused(err);
  }
  if (!isKind(kind)) return { ok: false, message: "Unknown list." };
  const parsed = vehicleOptionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error) };
  const v = parsed.data;
  const { table, entityType, noun } = OPTION_LISTS[kind];
  const code = optionCodeFrom(v.name);
  if (!id && !code) return { ok: false, message: "Check the highlighted fields.", fieldErrors: { name: ["Use at least one English letter or digit in the name."] } };
  const notSelf = id && UUID_RE.test(id) ? ne(table.id, id) : undefined;
  return saveMaster(ctx, {
    table,
    entityType,
    noun,
    id,
    // The code is set once, on create.
    values: id ? v : { ...v, code, sortOrder: sql`(select coalesce(max(${table.sortOrder}) + 1, 0) from ${table})` },
    audit: id ? undefined : { ...v, code },
    label: v.name,
    tag: MASTER_TAGS.vehicles,
    conflict: async (tx) => {
      const [dup] = await tx
        .select({ id: table.id })
        .from(table)
        .where(and(id ? sql`lower(${table.name}) = lower(${v.name})` : or(sql`lower(${table.name}) = lower(${v.name})`, eq(table.code, code)), notSelf))
        .limit(1);
      return dup ? { name: [`${v.name} is already in the list.`] } : null;
    },
  });
}

/** Unused options only; the database refuses to drop a code that records still use. */
export async function deleteVehicleOption(kind: VehicleOptionKind, id: string): Promise<ActionResult> {
  let ctx;
  try {
    ctx = await assertPlatform("vehicle_master", { superAdmin: true });
  } catch (err) {
    return refused(err);
  }
  if (!isKind(kind)) return { ok: false, message: "Unknown list." };
  const { table, entityType, noun, uses } = OPTION_LISTS[kind];
  return deleteMaster(ctx, {
    table,
    entityType,
    noun,
    id,
    label: (r) => String(r.name),
    tag: MASTER_TAGS.vehicles,
    // Never overridable: the code is a foreign key on every record that uses it.
    protect: async (tx) => {
      const n = await countOf(tx, sql`select ${uses} as n from ${table} where ${table.id} = ${id}`);
      return n ? `${plural(n, "record")} use it, so it can't be deleted. Set it to Inactive instead; it then stops appearing for new entries.` : null;
    },
    inUse: async () => null,
  });
}
