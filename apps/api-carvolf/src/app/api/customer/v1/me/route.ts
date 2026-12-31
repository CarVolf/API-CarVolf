import { ok } from "@bms-carvolf/core/server/api/handler";
import { customerRoute, readBody } from "@bms-carvolf/core/server/api/customer-handler";
import { accountView, deleteAccount, saveName } from "@bms-carvolf/core/features/customer-app/account";
import { nameSchema } from "@bms-carvolf/core/features/customer-app/schemas";

/** GET /api/customer/v1/me: who is signed in. `needs_details` until they give a name. */
export const GET = customerRoute(async (_request, customer) => ok(accountView(customer)), { nameless: true });

/** PATCH /api/customer/v1/me: { name, consentVersion? }. Finishes registration, which needs the consent, or changes the name later. */
export const PATCH = customerRoute(async (request, customer) => ok(await saveName(customer, await readBody(request, nameSchema))), { nameless: true });

/** DELETE /api/customer/v1/me: removes the account and cancels its open appointments. Garages keep their own records. */
export const DELETE = customerRoute(async (_request, customer) => {
  await deleteAccount(customer);
  return ok(null, { message: "Account deleted." });
}, { nameless: true });
