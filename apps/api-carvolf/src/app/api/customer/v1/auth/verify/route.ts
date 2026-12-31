import { ok } from "@bms-carvolf/core/server/api/handler";
import { publicCustomerRoute, readBody } from "@bms-carvolf/core/server/api/customer-handler";
import { verifyCode } from "@bms-carvolf/core/server/customer/sign-in";
import { accountView } from "@bms-carvolf/core/features/customer-app/account";
import { codeSchema } from "@bms-carvolf/core/features/customer-app/schemas";

/** POST /api/customer/v1/auth/verify: { mobile, code } → { token, expiresAt, state, customer }. A first sign-in makes the account. */
export const POST = publicCustomerRoute(async (request) => {
  const { mobile, code } = await readBody(request, codeSchema);
  const { token, expiresAt, customer } = await verifyCode(mobile, code, request.headers);
  return ok({ token, expiresAt: expiresAt.toISOString(), ...accountView(customer) });
});
