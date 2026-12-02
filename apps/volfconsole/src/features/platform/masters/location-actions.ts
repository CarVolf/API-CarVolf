"use server";

import { and, eq, ne, or, sql } from "drizzle-orm";
import { branch, city, customer, invoice, state } from "@bms-carvolf/database/schema";
import { assertPlatform } from "@/server/auth/session";
import { fieldErrorsFrom, type ActionResult } from "@/lib/action";
import { countOf, deleteMaster, MASTER_TAGS, plural, refused, saveMaster, UUID_RE } from "./server";
import { citySchema, stateSchema, type CityInput, type StateInput } from "./schemas";

export async function saveState(id: string | null, input: StateInput): Promise<ActionResult<{ id: string }>> {
  let ctx;
  try {
    ctx = await assertPlatform("locations");
  } catch (err) {
    return refused(err);
  }
  const parsed = stateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error) };
  const v = parsed.data;
  return saveMaster(ctx, {
    table: state,
    entityType: "state",
    noun: "state",
    id,
    values: v,
    label: v.name,
    tag: MASTER_TAGS.locations,
    conflict: async (tx) => {
      const others = await tx
        .select({ name: state.name, code: state.code, gstCode: state.gstCode })
        .from(state)
        .where(
          and(
            or(sql`lower(${state.name}) = lower(${v.name})`, eq(state.code, v.code), eq(state.gstCode, v.gstCode)),
            id && UUID_RE.test(id) ? ne(state.id, id) : undefined,
          ),
        );
      const errors: Record<string, string[]> = {};
      for (const o of others) {
        if (o.name.toLowerCase() === v.name.toLowerCase()) errors.name = [`${o.name} is already in the list.`];
        if (o.code === v.code) errors.code = [`${o.name} already uses ${v.code}.`];
        if (o.gstCode === v.gstCode) errors.gstCode = [`${o.name} already uses GST code ${v.gstCode}.`];
      }
      return Object.keys(errors).length ? errors : null;
    },
  });
}

export async function deleteState(id: string): Promise<ActionResult> {
  let ctx;
  try {
    ctx = await assertPlatform("locations");
  } catch (err) {
    return refused(err);
  }
  return deleteMaster(ctx, {
    table: state,
    entityType: "state",
    noun: "state",
    id,
    tag: MASTER_TAGS.locations,
    label: (r) => String(r.name),
    inUse: async (tx) => {
      const cities = await countOf(tx, sql`select count(*) as n from ${city} where ${city.stateId} = ${id}`);
      if (cities) return `It has ${plural(cities, "city", "cities")}. Delete them first.`;
      const used = await countOf(
        tx,
        sql`select (select count(*) from ${branch} where ${branch.stateId} = ${id})
          + (select count(*) from ${customer} where ${customer.stateId} = ${id})
          + (select count(*) from ${invoice} where ${invoice.placeOfSupplyStateId} = ${id}) as n`,
      );
      return used ? `Garage branches, customers or invoices use it (${plural(used, "record")}), so it stays.` : null;
    },
  });
}

export async function saveCity(id: string | null, input: CityInput): Promise<ActionResult<{ id: string }>> {
  let ctx;
  try {
    ctx = await assertPlatform("locations");
  } catch (err) {
    return refused(err);
  }
  const parsed = citySchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error) };
  const v = parsed.data;
  return saveMaster(ctx, {
    table: city,
    entityType: "city",
    noun: "city",
    id,
    values: v,
    label: v.name,
    tag: MASTER_TAGS.locations,
    conflict: async (tx) => {
      const [st] = await tx.select({ name: state.name }).from(state).where(eq(state.id, v.stateId));
      if (!st) return { stateId: ["This state no longer exists."] };
      const [dup] = await tx
        .select({ id: city.id })
        .from(city)
        .where(and(eq(city.stateId, v.stateId), sql`lower(${city.name}) = lower(${v.name})`, id && UUID_RE.test(id) ? ne(city.id, id) : undefined))
        .limit(1);
      return dup ? { name: [`${st.name} already has ${v.name}.`] } : null;
    },
  });
}

export async function deleteCity(id: string): Promise<ActionResult> {
  let ctx;
  try {
    ctx = await assertPlatform("locations");
  } catch (err) {
    return refused(err);
  }
  return deleteMaster(ctx, {
    table: city,
    entityType: "city",
    noun: "city",
    id,
    tag: MASTER_TAGS.locations,
    label: (r) => String(r.name),
    inUse: async (tx) => {
      const used = await countOf(
        tx,
        sql`select (select count(*) from ${branch} where ${branch.cityId} = ${id}) + (select count(*) from ${customer} where ${customer.cityId} = ${id}) as n`,
      );
      return used ? `Garage branches or customers use it (${plural(used, "record")}), so it stays.` : null;
    },
  });
}
