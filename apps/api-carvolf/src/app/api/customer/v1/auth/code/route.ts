import { ok } from "@bms-carvolf/core/server/api/handler";
import { publicCustomerRoute, readBody } from "@bms-carvolf/core/server/api/customer-handler";
import { requestCode } from "@bms-carvolf/core/server/customer/sign-in";
import { emailSchema } from "@bms-carvolf/core/features/customer-app/schemas";

/** POST /api/customer/v1/auth/code: { email }. Emails a one-time code. The answer is the same whether or not the address has an account. */
export const POST = publicCustomerRoute(async (request) => {
  const { email } = await readBody(request, emailSchema);
  await requestCode(email, request.headers);
  return ok(null, { message: "Code sent." });
});
