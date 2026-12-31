import { ok } from "@bms-carvolf/core/server/api/handler";
import { publicCustomerRoute, readBody } from "@bms-carvolf/core/server/api/customer-handler";
import { verifyCode } from "@bms-carvolf/core/server/customer/sign-in";
import { signInView } from "@bms-carvolf/core/features/customer-app/account";
import { codeSchema } from "@bms-carvolf/core/features/customer-app/schemas";

/** POST /api/customer/v1/auth/verify: { email, code } → { token, expiresAt, state, customer }. A first sign-in makes the account. */
export const POST = publicCustomerRoute(async (request) => {
  const { email, code } = await readBody(request, codeSchema);
  return ok(signInView(await verifyCode(email, code, request.headers)));
});
