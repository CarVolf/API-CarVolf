import { ok } from "@bms-carvolf/core/server/api/handler";
import { customerRoute } from "@bms-carvolf/core/server/api/customer-handler";
import { recentGarage } from "@bms-carvolf/core/features/customer-app/appointments";

/** GET /api/customer/v1/garages/recent: the garage the customer asked last, or null. */
export const GET = customerRoute(async (_request, customer) => ok(await recentGarage(customer)));
