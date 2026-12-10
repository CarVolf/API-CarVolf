"use server";

import { eq, inArray, sql } from "drizzle-orm";
import { partCompatibility, vehicle, vehicleMake, vehicleModel, vehicleVariant } from "@bms-carvolf/database/schema";
import { assertPlatform } from "../../../server/auth/session";
import { fieldErrorsFrom, type ActionResult } from "../../../lib/action";
import { countOf, deleteMaster, MASTER_TAGS, plural, refused, saveMaster } from "./server";
import { makeSchema, modelSchema, variantSchema, type MakeInput, type ModelInput, type VariantInput } from "./schemas";
import { makeSpec, modelSpec, variantSpec } from "./master-specs";

export async function saveMake(id: string | null, input: MakeInput): Promise<ActionResult<{ id: string }>> {
  let ctx;
  try {
    ctx = await assertPlatform("vehicle_master");
  } catch (err) {
    return refused(err);
  }
  const parsed = makeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error) };
  return saveMaster(ctx, makeSpec(id, parsed.data));
}

/** `force`: Super Admin deletes it even though garages use it (they keep their own copy). */
export async function deleteMake(id: string, force = false): Promise<ActionResult> {
  let ctx;
  try {
    ctx = await assertPlatform("vehicle_master", force ? { superAdmin: true } : undefined);
  } catch (err) {
    return refused(err);
  }
  return deleteMaster(ctx, {
    force,
    table: vehicleMake,
    entityType: "vehicle_make",
    noun: "manufacturer",
    id,
    tag: MASTER_TAGS.vehicles,
    label: (r) => String(r.name),
    // Garage records point at variants (vehicles) and models (part fits); only those block a delete.
    inUse: async (tx) => {
      const vehicles = await countOf(
        tx,
        sql`select count(*) as n from ${vehicle} v join ${vehicleVariant} vv on vv.id = v.variant_id join ${vehicleModel} vm on vm.id = vv.model_id where vm.make_id = ${id}`,
      );
      if (vehicles) return `${plural(vehicles, "vehicle")} across garages use its models. Set it to Inactive instead.`;
      const parts = await countOf(tx, sql`select count(*) as n from ${partCompatibility} pc join ${vehicleModel} vm on vm.id = pc.vehicle_model_id where vm.make_id = ${id}`);
      return parts ? `Garages list its models as a fit for ${plural(parts, "part")}. Set it to Inactive instead.` : null;
    },
    children: async (tx) => {
      const models = await tx.select({ id: vehicleModel.id }).from(vehicleModel).where(eq(vehicleModel.makeId, id));
      if (models.length === 0) return "";
      const variants = await tx.delete(vehicleVariant).where(inArray(vehicleVariant.modelId, models.map((m) => m.id))).returning({ id: vehicleVariant.id });
      await tx.delete(vehicleModel).where(eq(vehicleModel.makeId, id));
      return `with ${plural(models.length, "model")}${variants.length ? ` and ${plural(variants.length, "variant")}` : ""}`;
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
  return saveMaster(ctx, modelSpec(id, parsed.data));
}

/** `force`: Super Admin deletes it even though garages use it (they keep their own copy). */
export async function deleteModel(id: string, force = false): Promise<ActionResult> {
  let ctx;
  try {
    ctx = await assertPlatform("vehicle_master", force ? { superAdmin: true } : undefined);
  } catch (err) {
    return refused(err);
  }
  return deleteMaster(ctx, {
    force,
    table: vehicleModel,
    entityType: "vehicle_model",
    noun: "model",
    id,
    tag: MASTER_TAGS.vehicles,
    label: (r) => String(r.name),
    inUse: async (tx) => {
      const vehicles = await countOf(tx, sql`select count(*) as n from ${vehicle} v join ${vehicleVariant} vv on vv.id = v.variant_id where vv.model_id = ${id}`);
      if (vehicles) return `${plural(vehicles, "vehicle")} across garages use its variants. Set it to Inactive instead.`;
      const parts = await countOf(tx, sql`select count(*) as n from ${partCompatibility} where ${partCompatibility.vehicleModelId} = ${id}`);
      return parts ? `Garages list it as a fit for ${plural(parts, "part")}. Set it to Inactive instead.` : null;
    },
    children: async (tx) => {
      const variants = await tx.delete(vehicleVariant).where(eq(vehicleVariant.modelId, id)).returning({ id: vehicleVariant.id });
      return variants.length ? `with ${plural(variants.length, "variant")}` : "";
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
  return saveMaster(ctx, variantSpec(id, parsed.data));
}

/** `force`: Super Admin deletes it even though garages use it (they keep their own copy). */
export async function deleteVariant(id: string, force = false): Promise<ActionResult> {
  let ctx;
  try {
    ctx = await assertPlatform("vehicle_master", force ? { superAdmin: true } : undefined);
  } catch (err) {
    return refused(err);
  }
  return deleteMaster(ctx, {
    force,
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
