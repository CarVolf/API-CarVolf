import { ok } from "@bms-carvolf/core/server/api/handler";
import { customerRoute, pathId, readBody } from "@bms-carvolf/core/server/api/customer-handler";
import { registerWithGarage } from "@bms-carvolf/core/features/customer-app/appointments";
import { GARAGE_GONE } from "@bms-carvolf/core/features/customer-app/garages";
import { registerSchema } from "@bms-carvolf/core/features/customer-app/schemas";

/** POST /api/customer/v1/garages/{id}/registration: { vehicleId? }. 201 the first time; registering again changes nothing. */
export const POST = customerRoute<{ id: string }>(async (request, customer, route) => {
  const id = await pathId(route, GARAGE_GONE);
  const { vehicleId } = await readBody(request, registerSchema);
  const { created, registration } = await registerWithGarage(customer, id, vehicleId ?? null);
  return ok(registration, { status: created ? 201 : 200 });
});
