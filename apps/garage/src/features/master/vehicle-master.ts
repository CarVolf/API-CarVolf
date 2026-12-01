import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { asc, ne } from "drizzle-orm";
import { db } from "@/server/db";
import { vehicleMake, vehicleModel, vehicleVariant } from "@bms-carvolf/database/schema";
import type { Fuel, Transmission } from "@/features/vehicles/schemas";

export type VehicleMasterOptions = {
  makes: { id: string; name: string }[];
  models: { id: string; makeId: string; name: string }[];
  variants: { id: string; modelId: string; name: string; fuel: Fuel; transmission: Transmission }[];
};

/** Makes, models and variants for the vehicle form (inactive entries hidden). Cached; the console invalidates by tag. */
export async function getVehicleMaster(): Promise<VehicleMasterOptions> {
  "use cache";
  cacheLife("days");
  cacheTag("master:vehicles");
  const [makes, models, variants] = await Promise.all([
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
  ]);
  return { makes, models, variants };
}
