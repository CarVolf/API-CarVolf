import { ok } from "@bms-carvolf/core/server/api/handler";
import { customerRoute, pathId } from "@bms-carvolf/core/server/api/customer-handler";
import { makeCurrent } from "@bms-carvolf/core/features/customer-app/account";

/** POST /api/customer/v1/vehicles/{id}/current: makes it the current vehicle. Answers with the list, this one first. */
export const POST = customerRoute<{ id: string }>(async (_request, customer, route) => ok(await makeCurrent(customer, await pathId(route, "This vehicle is no longer in your account."))));
