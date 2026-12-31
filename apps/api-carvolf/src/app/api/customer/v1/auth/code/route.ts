import { ok } from "@bms-carvolf/core/server/api/handler";
import { publicCustomerRoute, readBody } from "@bms-carvolf/core/server/api/customer-handler";
import { requestCode } from "@bms-carvolf/core/server/customer/sign-in";
import { mobileSchema } from "@bms-carvolf/core/features/customer-app/schemas";

/** POST /api/customer/v1/auth/code: { mobile }. Sends a one-time code. The answer is the same whether or not the number has an account. */
export const POST = publicCustomerRoute(async (request) => {
  const { mobile } = await readBody(request, mobileSchema);
  await requestCode(mobile, request.headers);
  return ok(null, { message: "Code sent." });
});
