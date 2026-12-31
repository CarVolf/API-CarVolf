import { ok } from "@bms-carvolf/core/server/api/handler";
import { customerRoute, pathId } from "@bms-carvolf/core/server/api/customer-handler";
import { removeVehicle } from "@bms-carvolf/core/features/customer-app/account";

/** DELETE /api/customer/v1/vehicles/{id}. Refused while the vehicle has an open appointment. */
export const DELETE = customerRoute<{ id: string }>(async (_request, customer, route) => {
  await removeVehicle(customer, await pathId(route, "This vehicle is no longer in your account."));
  return ok(null, { message: "Vehicle removed." });
});
