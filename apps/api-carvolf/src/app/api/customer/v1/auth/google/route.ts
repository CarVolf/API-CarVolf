import { ok } from "@bms-carvolf/core/server/api/handler";
import { publicCustomerRoute, readBody } from "@bms-carvolf/core/server/api/customer-handler";
import { signInWithGoogle } from "@bms-carvolf/core/server/customer/sign-in";
import { signInView } from "@bms-carvolf/core/features/customer-app/account";
import { googleSchema } from "@bms-carvolf/core/features/customer-app/schemas";

/** POST /api/customer/v1/auth/google: { idToken } → the same answer as auth/verify. Each token works once. */
export const POST = publicCustomerRoute(async (request) => {
  const { idToken } = await readBody(request, googleSchema);
  return ok(signInView(await signInWithGoogle(idToken, request.headers)));
});
