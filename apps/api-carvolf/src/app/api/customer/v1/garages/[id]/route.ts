import { ok } from "@bms-carvolf/core/server/api/handler";
import { customerRoute, pathId } from "@bms-carvolf/core/server/api/customer-handler";
import { GARAGE_GONE, garageDetails } from "@bms-carvolf/core/features/customer-app/garages";

/** GET /api/customer/v1/garages/{id}. One that doesn't take bookings is not found. */
export const GET = customerRoute<{ id: string }>(async (_request, _customer, route) => ok(await garageDetails(await pathId(route, GARAGE_GONE))));
