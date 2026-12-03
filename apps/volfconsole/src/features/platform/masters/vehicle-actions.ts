"use server";

import { and, eq, ne, sql } from "drizzle-orm";
import { partCompatibility, vehicle, vehicleMake, vehicleModel, vehicleVariant } from "@bms-carvolf/database/schema";
import { assertPlatform } from "@/server/auth/session";
import { fieldErrorsFrom, type ActionResult } from "@/lib/action";
import { countOf, deleteMaster, MASTER_TAGS, plural, refused, saveMaster, UUID_RE } from "./server";
import { makeSchema, modelSchema, variantSchema, type MakeInput, type ModelInput, type VariantInput } from "./schemas";
import { optionProblem } from "./vehicle-option-tables";

const notSelf = (col: Parameters<typeof ne>[0], id: string | null) => (id && UUID_RE.test(id) ? ne(col, id) : undefined);

export async function saveMake(id: string | null, input: MakeInput): Promise<ActionResult<{ id: string }>> {
  let ctx;
  try {
    ctx = await assertPlatform("vehicle_master");
  } catch (err) {
    return refused(err);
  }
  const parsed = makeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error) };
  const v = parsed.data;
  return saveMaster(ctx, {
    table: vehicleMake,
    entityType: "vehicle_make",
    noun: "manufacturer",
    id,
    values: v,
    label: v.name,
    tag: MASTER_TAGS.vehicles,
    conflict: async (tx) => {
      const [current] = id && UUID_RE.test(id) ? await tx.select({ segment: vehicleMake.segment }).from(vehicleMake).where(eq(vehicleMake.id, id)) : [];
      const segmentProblem = await optionProblem(tx, "segment", v.segment, current?.segment);
      if (segmentProblem) return { segment: [segmentProblem] };
      const [dup] = await tx
        .select({ id: vehicleMake.id })
        .from(vehicleMake)
        .where(and(sql`lower(${vehicleMake.name}) = lower(${v.name})`, notSelf(vehicleMake.id, id)))
        .limit(1);
      return dup ? { name: [`${v.name} is already in the master.`] } : null;
    },
  });
}

export async function deleteMake(id: string): Promise<ActionResult> {
  let ctx;
  try {
    ctx = await assertPlatform("vehicle_master");
  } catch (err) {
    return refused(err);
  }
  return deleteMaster(ctx, {
    table: vehicleMake,
    entityType: "vehicle_make",
    noun: "manufacturer",
    id,
    tag: MASTER_TAGS.vehicles,
    label: (r) => String(r.name),
    inUse: async (tx) => {
      const models = await countOf(tx, sql`select count(*) as n from ${vehicleModel} where ${vehicleModel.makeId} = ${id}`);
      return models ? `It has ${plural(models, "model")}. Set it to Inactive instead, or delete its models first.` : null;
    },
  });
}

export async function saveModel(id: string | null, input: ModelInput): Promise<ActionResult<{ id: string }>> {
  let ctx;
  try {
    ctx = await assertPlatform("vehicle_master");
  } catch (err) {
    return refused(err);
  }
  const parsed = modelSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error) };
  const v = parsed.data;
  return saveMaster(ctx, {
    table: vehicleModel,
    entityType: "vehicle_model",
    noun: "model",
    id,
    values: v,
    label: v.name,
    tag: MASTER_TAGS.vehicles,
    conflict: async (tx) => {
      const [make] = await tx.select({ id: vehicleMake.id }).from(vehicleMake).where(eq(vehicleMake.id, v.makeId));
      if (!make) return { makeId: ["This manufacturer no longer exists."] };
      const [dup] = await tx
        .select({ id: vehicleModel.id })
        .from(vehicleModel)
        .where(and(eq(vehicleModel.makeId, v.makeId), sql`lower(${vehicleModel.name}) = lower(${v.name})`, notSelf(vehicleModel.id, id)))
        .limit(1);
      return dup ? { name: [`This manufacturer already has a model called ${v.name}.`] } : null;
    },
  });
}

export async function deleteModel(id: string): Promise<ActionResult> {
  let ctx;
  try {
    ctx = await assertPlatform("vehicle_master");
  } catch (err) {
    return refused(err);
  }
  return deleteMaster(ctx, {
    table: vehicleModel,
    entityType: "vehicle_model",
    noun: "model",
    id,
    tag: MASTER_TAGS.vehicles,
    label: (r) => String(r.name),
    inUse: async (tx) => {
      const variants = await countOf(tx, sql`select count(*) as n from ${vehicleVariant} where ${vehicleVariant.modelId} = ${id}`);
      if (variants) return `It has ${plural(variants, "variant")}. Set it to Inactive instead, or delete its variants first.`;
      const parts = await countOf(tx, sql`select count(*) as n from ${partCompatibility} where ${partCompatibility.vehicleModelId} = ${id}`);
      return parts ? `Garages list it as a fit for ${plural(parts, "part")}. Set it to Inactive instead.` : null;
    },
  });
}

export async function saveVariant(id: string | null, input: VariantInput): Promise<ActionResult<{ id: string }>> {
  let ctx;
  try {
    ctx = await assertPlatform("vehicle_master");
  } catch (err) {
    return refused(err);
  }
  const parsed = variantSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error) };
  const v = parsed.data;
  return saveMaster(ctx, {
    table: vehicleVariant,
    entityType: "vehicle_variant",
    noun: "variant",
    id,
    values: v,
    label: v.name,
    tag: MASTER_TAGS.vehicles,
    conflict: async (tx) => {
      const [model] = await tx.select({ id: vehicleModel.id }).from(vehicleModel).where(eq(vehicleModel.id, v.modelId));
      if (!model) return { modelId: ["This model no longer exists."] };
      const [current] = id && UUID_RE.test(id) ? await tx.select({ fuel: vehicleVariant.fuel, transmission: vehicleVariant.transmission }).from(vehicleVariant).where(eq(vehicleVariant.id, id)) : [];
      const fuelProblem = await optionProblem(tx, "fuel", v.fuel, current?.fuel);
      const txProblem = await optionProblem(tx, "transmission", v.transmission, current?.transmission);
      if (fuelProblem || txProblem) return { fuel: fuelProblem ? [fuelProblem] : undefined, transmission: txProblem ? [txProblem] : undefined };
      const [dup] = await tx
        .select({ id: vehicleVariant.id })
        .from(vehicleVariant)
        .where(
          and(
            eq(vehicleVariant.modelId, v.modelId),
            sql`lower(${vehicleVariant.name}) = lower(${v.name})`,
            eq(vehicleVariant.fuel, v.fuel),
            eq(vehicleVariant.transmission, v.transmission),
            notSelf(vehicleVariant.id, id),
          ),
        )
        .limit(1);
      return dup ? { name: [`This model already has ${v.name} with the same fuel and transmission.`] } : null;
    },
  });
}

export async function deleteVariant(id: string): Promise<ActionResult> {
  let ctx;
  try {
    ctx = await assertPlatform("vehicle_master");
  } catch (err) {
    return refused(err);
  }
  return deleteMaster(ctx, {
    table: vehicleVariant,
    entityType: "vehicle_variant",
    noun: "variant",
    id,
    tag: MASTER_TAGS.vehicles,
    label: (r) => String(r.name),
    inUse: async (tx) => {
      // Archived vehicles count too: deleting would silently unlink their history.
      const vehicles = await countOf(tx, sql`select count(*) as n from ${vehicle} where ${vehicle.variantId} = ${id}`);
      return vehicles ? `${plural(vehicles, "vehicle")} across garages use it. Set it to Inactive instead.` : null;
    },
  });
}
