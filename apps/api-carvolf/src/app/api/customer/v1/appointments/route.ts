import { ok, readJson } from "@bms-carvolf/core/server/api/handler";
import { customerErrorResponse, customerRoute, parseBody } from "@bms-carvolf/core/server/api/customer-handler";
import { idempotent } from "@bms-carvolf/core/server/api/idempotency";
import { listAppointments, requestAppointment } from "@bms-carvolf/core/features/customer-app/appointments";
import { bookingSchema } from "@bms-carvolf/core/features/customer-app/schemas";

/** GET /api/customer/v1/appointments: the customer's own, newest request first. */
export const GET = customerRoute(async (_request, customer) => ok(await listAppointments(customer)));

/** POST /api/customer/v1/appointments, with an Idempotency-Key. Always a request: only the garage confirms it. */
export const POST = customerRoute(async (request, customer) => {
  const body = await readJson(request);
  const who = { principal: "customer", principalId: customer.id } as const;
  return idempotent(request, who, { route: "/api/customer/v1/appointments", body, onError: customerErrorResponse }, async (key) =>
    ok(await requestAppointment(customer, parseBody(bookingSchema, body), key), { status: 201 }));
});
