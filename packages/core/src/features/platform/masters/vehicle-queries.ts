import "server-only";
import { and, asc, count, desc, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import { db } from "../../../server/db";
import { fuelMaster, transmissionMaster, vehicle, vehicleMake, vehicleModel, vehicleSegmentMaster, vehicleVariant } from "@bms-carvolf/database/schema";
import { requirePlatform } from "../../../server/auth/session";
import { offsetOf, type ListParams } from "../../../lib/list-params";
import { likePattern, uuidOrUndefined } from "./server";
import { MASTER_STATUSES, type MasterStatus } from "./schemas";
import type { VehicleOption } from "../../vehicles/options";

export const MAKE_SORT = ["name", "models", "vehicles", "status"] as const;
export const MODEL_SORT = ["name", "make", "variants", "vehicles", "status"] as const;
export const VARIANT_SORT = ["name", "model", "fuel", "vehicles", "status"] as const;

const optionCodeOrUndefined = (v: string | undefined) => (v && /^[a-z0-9_]{1,40}$/.test(v) ? v : undefined);
const pick = <T extends string>(list: readonly T[], v: string | undefined) => (v && (list as readonly string[]).includes(v) ? (v as T) : undefined);

// Correlated counts. Outer columns are written fully qualified: Drizzle drops the table name
// from columns in single-table selects, which would bind them to the inner table instead.
// Live vehicles in any garage linked to the master through their variant.
const vehiclesForVariant = sql<number>`(select count(*)::int from vehicle v where v.variant_id = "vehicle_variant"."id" and v.deleted_at is null)`;
const vehiclesForModel = sql<number>`(select count(*)::int from vehicle v join vehicle_variant vv on vv.id = v.variant_id where vv.model_id = "vehicle_model"."id" and v.deleted_at is null)`;
const vehiclesForMake = sql<number>`(select count(*)::int from vehicle v join vehicle_variant vv on vv.id = v.variant_id join vehicle_model vm on vm.id = vv.model_id where vm.make_id = "vehicle_make"."id" and v.deleted_at is null)`;
const modelsForMake = sql<number>`(select count(*)::int from vehicle_model vm where vm.make_id = "vehicle_make"."id")`;
const variantsForMake = sql<number>`(select count(*)::int from vehicle_variant vv join vehicle_model vm on vm.id = vv.model_id where vm.make_id = "vehicle_make"."id")`;
const variantsForModel = sql<number>`(select count(*)::int from vehicle_variant vv where vv.model_id = "vehicle_model"."id")`;
// Option names from the Vehicle Master option lists.
const segmentName = sql<string>`coalesce((select s.name from vehicle_segment_master s where s.code = "vehicle_make"."segment"), "vehicle_make"."segment")`;
const fuelName = sql<string>`coalesce((select f.name from fuel_master f where f.code = "vehicle_variant"."fuel"), "vehicle_variant"."fuel")`;
const transmissionName = sql<string>`coalesce((select t.name from transmission_master t where t.code = "vehicle_variant"."transmission"), "vehicle_variant"."transmission")`;
const partsForModel = sql<number>`(select count(*)::int from part_compatibility pc where pc.vehicle_model_id = "vehicle_model"."id")`;

export type VehicleMasterStats = { makes: number; models: number; variants: number; linkedVehicles: number };

export async function vehicleMasterStats(): Promise<VehicleMasterStats> {
  await requirePlatform("vehicle_master");
  const [[makes], [models], [variants], [linked]] = await Promise.all([
    db.select({ n: count() }).from(vehicleMake),
    db.select({ n: count() }).from(vehicleModel),
    db.select({ n: count() }).from(vehicleVariant),
    // tenant-scope: console master stats: vehicles linked to a variant across all garages
    db.select({ n: count() }).from(vehicle).where(sql`${vehicle.variantId} is not null and ${vehicle.deletedAt} is null`),
  ]);
  return { makes: makes!.n, models: models!.n, variants: variants!.n, linkedVehicles: linked!.n };
}

export type MakeRow = { id: string; name: string; segment: string; segmentName: string; country: string | null; status: MasterStatus; models: number; variants: number; vehicles: number };
export type MakeFilters = { segment?: string; status?: string };

export async function listMakes(params: ListParams, filters: MakeFilters = {}): Promise<{ rows: MakeRow[]; total: number }> {
  await requirePlatform("vehicle_master");
  const q = params.q?.trim();
  const segment = optionCodeOrUndefined(filters.segment);
  const status = pick(MASTER_STATUSES, filters.status);
  const where = and(
    q ? or(ilike(vehicleMake.name, likePattern(q)), ilike(vehicleMake.country, likePattern(q))) : undefined,
    segment ? eq(vehicleMake.segment, segment) : undefined,
    status ? eq(vehicleMake.status, status) : undefined,
  );
  const sortCol = { name: vehicleMake.name, models: modelsForMake, vehicles: vehiclesForMake, status: vehicleMake.status }[params.sort?.field ?? "name"] ?? vehicleMake.name;
  const order = params.sort?.dir === "desc" ? desc(sortCol) : asc(sortCol);
  const [rows, [totalRow]] = await Promise.all([
    db
      .select({
        id: vehicleMake.id,
        name: vehicleMake.name,
        segment: vehicleMake.segment,
        segmentName,
        country: vehicleMake.country,
        status: vehicleMake.status,
        models: modelsForMake,
        variants: variantsForMake,
        vehicles: vehiclesForMake,
      })
      .from(vehicleMake)
      .where(where)
      .orderBy(order, asc(vehicleMake.name))
      .limit(params.size)
      .offset(offsetOf(params)),
    db.select({ n: count() }).from(vehicleMake).where(where),
  ]);
  return { rows, total: totalRow!.n };
}

export type ModelRow = {
  id: string;
  makeId: string;
  makeName: string;
  name: string;
  bodyType: string | null;
  launchYear: number | null;
  status: MasterStatus;
  variants: number;
  vehicles: number;
  parts: number;
};
export type ModelFilters = { makeId?: string; status?: string };

export async function listModels(params: ListParams, filters: ModelFilters = {}): Promise<{ rows: ModelRow[]; total: number }> {
  await requirePlatform("vehicle_master");
  const q = params.q?.trim();
  const makeId = uuidOrUndefined(filters.makeId);
  const status = pick(MASTER_STATUSES, filters.status);
  const where = and(
    q ? or(ilike(vehicleModel.name, likePattern(q)), ilike(vehicleMake.name, likePattern(q))) : undefined,
    makeId ? eq(vehicleModel.makeId, makeId) : undefined,
    status ? eq(vehicleModel.status, status) : undefined,
  );
  const sortCol =
    { name: vehicleModel.name, make: vehicleMake.name, variants: variantsForModel, vehicles: vehiclesForModel, status: vehicleModel.status }[params.sort?.field ?? "name"] ??
    vehicleModel.name;
  const order = params.sort?.dir === "desc" ? desc(sortCol) : asc(sortCol);
  const [rows, [totalRow]] = await Promise.all([
    db
      .select({
        id: vehicleModel.id,
        makeId: vehicleModel.makeId,
        makeName: vehicleMake.name,
        name: vehicleModel.name,
        bodyType: vehicleModel.bodyType,
        launchYear: vehicleModel.launchYear,
        status: vehicleModel.status,
        variants: variantsForModel,
        vehicles: vehiclesForModel,
        parts: partsForModel,
      })
      .from(vehicleModel)
      .innerJoin(vehicleMake, eq(vehicleMake.id, vehicleModel.makeId))
      .where(where)
      .orderBy(order, asc(vehicleMake.name), asc(vehicleModel.name))
      .limit(params.size)
      .offset(offsetOf(params)),
    db.select({ n: count() }).from(vehicleModel).innerJoin(vehicleMake, eq(vehicleMake.id, vehicleModel.makeId)).where(where),
  ]);
  return { rows, total: totalRow!.n };
}

export type VariantRow = {
  id: string;
  modelId: string;
  modelName: string;
  makeName: string;
  name: string;
  fuel: string;
  fuelName: string;
  transmission: string;
  transmissionName: string;
  engineCc: number | null;
  status: MasterStatus;
  vehicles: number;
};
export type VariantFilters = { makeId?: string; modelId?: string; fuel?: string; status?: string };

export async function listVariants(params: ListParams, filters: VariantFilters = {}): Promise<{ rows: VariantRow[]; total: number }> {
  await requirePlatform("vehicle_master");
  const q = params.q?.trim();
  const makeId = uuidOrUndefined(filters.makeId);
  const modelId = uuidOrUndefined(filters.modelId);
  const fuel = optionCodeOrUndefined(filters.fuel);
  const status = pick(MASTER_STATUSES, filters.status);
  const conditions: (SQL | undefined)[] = [
    q ? or(ilike(vehicleVariant.name, likePattern(q)), ilike(vehicleModel.name, likePattern(q)), ilike(vehicleMake.name, likePattern(q))) : undefined,
    makeId ? eq(vehicleModel.makeId, makeId) : undefined,
    modelId ? eq(vehicleVariant.modelId, modelId) : undefined,
    fuel ? eq(vehicleVariant.fuel, fuel) : undefined,
    status ? eq(vehicleVariant.status, status) : undefined,
  ];
  const where = and(...conditions);
  const sortCol =
    { name: vehicleVariant.name, model: vehicleModel.name, fuel: vehicleVariant.fuel, vehicles: vehiclesForVariant, status: vehicleVariant.status }[params.sort?.field ?? "model"] ??
    vehicleModel.name;
  const order = params.sort?.dir === "desc" ? desc(sortCol) : asc(sortCol);
  const base = () =>
    db
      .select({
        id: vehicleVariant.id,
        modelId: vehicleVariant.modelId,
        modelName: vehicleModel.name,
        makeName: vehicleMake.name,
        name: vehicleVariant.name,
        fuel: vehicleVariant.fuel,
        fuelName,
        transmission: vehicleVariant.transmission,
        transmissionName,
        engineCc: vehicleVariant.engineCc,
        status: vehicleVariant.status,
        vehicles: vehiclesForVariant,
      })
      .from(vehicleVariant)
      .innerJoin(vehicleModel, eq(vehicleModel.id, vehicleVariant.modelId))
      .innerJoin(vehicleMake, eq(vehicleMake.id, vehicleModel.makeId));
  const [rows, [totalRow]] = await Promise.all([
    base()
      .where(where)
      .orderBy(order, asc(vehicleMake.name), asc(vehicleModel.name), asc(vehicleVariant.name))
      .limit(params.size)
      .offset(offsetOf(params)),
    db
      .select({ n: count() })
      .from(vehicleVariant)
      .innerJoin(vehicleModel, eq(vehicleModel.id, vehicleVariant.modelId))
      .innerJoin(vehicleMake, eq(vehicleMake.id, vehicleModel.makeId))
      .where(where),
  ]);
  return { rows, total: totalRow!.n };
}

export type VehicleMasterPickers = {
  makes: { id: string; name: string }[];
  models: { id: string; makeId: string; name: string; makeName: string }[];
  /** Fuel types, transmissions and segments, inactive ones included (dialogs show them only for rows that use them). */
  fuels: VehicleOption[];
  transmissions: VehicleOption[];
  segments: VehicleOption[];
};

type OptionTable = typeof fuelMaster | typeof transmissionMaster | typeof vehicleSegmentMaster;
const optionList = (table: OptionTable) =>
  db
    .select({ code: table.code, name: table.name, status: table.status })
    .from(table)
    .orderBy(asc(table.sortOrder), asc(table.name))
    .then((rows) => rows.map((r) => ({ code: r.code, name: r.name, active: r.status !== "inactive" })));

/** Every make and model (a few hundred rows) for filters and the parent pickers in dialogs. */
export async function vehicleMasterPickers(): Promise<VehicleMasterPickers> {
  await requirePlatform("vehicle_master");
  const [makes, models, fuels, transmissions, segments] = await Promise.all([
    db.select({ id: vehicleMake.id, name: vehicleMake.name }).from(vehicleMake).orderBy(asc(vehicleMake.name)),
    db
      .select({ id: vehicleModel.id, makeId: vehicleModel.makeId, name: vehicleModel.name, makeName: vehicleMake.name })
      .from(vehicleModel)
      .innerJoin(vehicleMake, eq(vehicleMake.id, vehicleModel.makeId))
      .orderBy(asc(vehicleMake.name), asc(vehicleModel.name)),
    optionList(fuelMaster),
    optionList(transmissionMaster),
    optionList(vehicleSegmentMaster),
  ]);
  return { makes, models, fuels, transmissions, segments };
}
