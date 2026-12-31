import { ok } from "@bms-carvolf/core/server/api/handler";
import { customerRoute, readBody } from "@bms-carvolf/core/server/api/customer-handler";
import { searchGarages } from "@bms-carvolf/core/features/customer-app/garages";
import { searchSchema } from "@bms-carvolf/core/features/customer-app/schemas";

/** POST /api/customer/v1/garages/search: { query, category }. Garages that take bookings; blank means all. */
export const POST = customerRoute(async (request) => ok(await searchGarages(await readBody(request, searchSchema))));
