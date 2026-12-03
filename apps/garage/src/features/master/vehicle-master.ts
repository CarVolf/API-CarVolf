import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { asc, ne } from "drizzle-orm";
import { db } from "@/server/db";
import { fuelMaster, transmissionMaster, vehicleMake, vehicleModel, vehicleVariant } from "@bms-carvolf/database/schema";
import type { VehicleOption } from "@/features/vehicles/options";

export type { VehicleOption } from "@/features/vehicles/options";

export type VehicleMasterOptions = {
  makes: { id: string; name: string }[];
  models: { id: string; makeId: string; name: string }[];
  variants: { id: string; modelId: string; name: string; fuel: string; transmission: string }[];
  /** Every fuel type and transmission, inactive ones included so old records still show their name. */
  fuels: VehicleOption[];
  transmissions: VehicleOption[];
};

const optionRows = (table: typeof fuelMaster | typeof transmissionMaster) =>
  db
    .select({ code: table.code, name: table.name, status: table.status })
    .from(table)
    .orderBy(asc(table.sortOrder), asc(table.name))
    .then((rows) => rows.map((r) => ({ code: r.code, name: r.name, active: r.status !== "inactive" })));

/** Makes, models and variants for the vehicle form (inactive entries hidden), plus the fuel and transmission lists. Cached; the console invalidates by tag. */
export async function getVehicleMaster(): Promise<VehicleMasterOptions> {
  "use cache";
  cacheLife("days");
  cacheTag("master:vehicles");
  const [makes, models, variants, fuels, transmissions] = await Promise.all([
    db.select({ id: vehicleMake.id, name: vehicleMake.name }).from(vehicleMake).where(ne(vehicleMake.status, "inactive")).orderBy(asc(vehicleMake.name)),
    db
      .select({ id: vehicleModel.id, makeId: vehicleModel.makeId, name: vehicleModel.name })
      .from(vehicleModel)
      .where(ne(vehicleModel.status, "inactive"))
      .orderBy(asc(vehicleModel.name)),
    db
      .select({
        id: vehicleVariant.id,
        modelId: vehicleVariant.modelId,
        name: vehicleVariant.name,
        fuel: vehicleVariant.fuel,
        transmission: vehicleVariant.transmission,
      })
      .from(vehicleVariant)
      .where(ne(vehicleVariant.status, "inactive"))
      .orderBy(asc(vehicleVariant.name)),
    optionRows(fuelMaster),
    optionRows(transmissionMaster),
  ]);
  return { makes, models, variants, fuels, transmissions };
}
