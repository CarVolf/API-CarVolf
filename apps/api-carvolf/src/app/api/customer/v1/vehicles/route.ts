import { ok } from "@bms-carvolf/core/server/api/handler";
import { customerRoute, readBody } from "@bms-carvolf/core/server/api/customer-handler";
import { addVehicle, listVehicles } from "@bms-carvolf/core/features/customer-app/account";
import { vehicleSchema } from "@bms-carvolf/core/features/customer-app/schemas";

/** GET /api/customer/v1/vehicles: the customer's own vehicles, the current one first. */
export const GET = customerRoute(async (_request, customer) => ok(await listVehicles(customer)));

/** POST /api/customer/v1/vehicles. It becomes the current one. The same registration twice is refused, so a retry can't add two. */
export const POST = customerRoute(async (request, customer) => ok(await addVehicle(customer, await readBody(request, vehicleSchema)), { status: 201 }));
