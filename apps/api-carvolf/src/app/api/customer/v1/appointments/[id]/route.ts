import { ok } from "@bms-carvolf/core/server/api/handler";
import { customerRoute, pathId } from "@bms-carvolf/core/server/api/customer-handler";
import { getAppointment } from "@bms-carvolf/core/features/customer-app/appointments";

/** GET /api/customer/v1/appointments/{id}. Someone else's is not found. */
export const GET = customerRoute<{ id: string }>(async (_request, customer, route) => ok(await getAppointment(customer, await pathId(route, "This appointment was not found."))));
