import { ok } from "@bms-carvolf/core/server/api/handler";
import { customerRoute } from "@bms-carvolf/core/server/api/customer-handler";
import { signOutCustomer } from "@bms-carvolf/core/server/customer/auth";

/** POST /api/customer/v1/auth/sign-out: ends this token's session. */
export const POST = customerRoute(async (request) => {
  await signOutCustomer(request.headers);
  return ok(null, { message: "Signed out." });
}, { unfinished: true });
