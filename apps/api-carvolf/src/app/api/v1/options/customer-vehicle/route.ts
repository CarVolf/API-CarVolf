import { apiRoute, fromAction } from "@bms-carvolf/core/server/api/handler";
import { assertCan } from "@bms-carvolf/core/server/auth/session";
import { customerVehicleFormOptions } from "@bms-carvolf/core/features/customers/customer-vehicle-actions";

/**
 * GET /api/v1/options/customer-vehicle: what Register Vehicle (inside Create Job Card) offers, as the web's form:
 * the vehicle master (makes, models, variants with their fuel and transmission, fuel and transmission options) and
 * the states and cities for a new customer's address. Needs vehicles/view.
 */
export const GET = apiRoute(async () => {
  // 403 before any query; the action checks the same right again.
  await assertCan("vehicles", "view");
  return fromAction(await customerVehicleFormOptions());
});
