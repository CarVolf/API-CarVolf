import { ok } from "@bms-carvolf/core/server/api/handler";
import { customerRoute, pathId, readBody } from "@bms-carvolf/core/server/api/customer-handler";
import { cancelAppointment } from "@bms-carvolf/core/features/customer-app/appointments";
import { cancelSchema } from "@bms-carvolf/core/features/customer-app/schemas";

/** POST /api/customer/v1/appointments/{id}/cancel: { reason }, one of the fixed list. */
export const POST = customerRoute<{ id: string }>(async (request, customer, route) => {
  const id = await pathId(route, "This appointment was not found.");
  return ok(await cancelAppointment(customer, id, (await readBody(request, cancelSchema)).reason));
});
