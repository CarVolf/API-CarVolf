import { ok } from "@bms-carvolf/core/server/api/handler";
import { customerRoute, readBody } from "@bms-carvolf/core/server/api/customer-handler";
import { accountView, deleteAccount, saveDetails } from "@bms-carvolf/core/features/customer-app/account";
import { detailsSchema } from "@bms-carvolf/core/features/customer-app/schemas";

/** GET /api/customer/v1/me: who is signed in. `needs_details` until they have given a name, a mobile number and their consent. */
export const GET = customerRoute(async (_request, customer) => ok(accountView(customer)), { unfinished: true });

/** PATCH /api/customer/v1/me: { name, mobile, consentVersion? }. Finishes registration, which needs the consent, or changes the details later. */
export const PATCH = customerRoute(async (request, customer) => ok(await saveDetails(customer, await readBody(request, detailsSchema))), { unfinished: true });

/** DELETE /api/customer/v1/me: removes the account and cancels its open appointments. Garages keep their own records. */
export const DELETE = customerRoute(async (_request, customer) => {
  await deleteAccount(customer);
  return ok(null, { message: "Account deleted." });
}, { unfinished: true });
