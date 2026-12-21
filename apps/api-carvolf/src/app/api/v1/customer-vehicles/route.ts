import { apiRoute, ok, readJson } from "@bms-carvolf/core/server/api/handler";
import { createdFrom } from "@bms-carvolf/core/server/api/forms";
import { assertCan } from "@bms-carvolf/core/server/auth/session";
import { createCustomerWithVehicle } from "@bms-carvolf/core/features/customers/customer-vehicle-actions";
import type { CustomerVehicleInput } from "@bms-carvolf/core/features/customers/customer-vehicle-schema";

/**
 * POST /api/v1/customer-vehicles: Register Vehicle, through the web's createCustomerWithVehicle. Adds the vehicle
 * for an existing customer (`existingCustomerId`; vehicles/create) or for a new one (`customer`; also
 * customers/create), with its ownership record, in one transaction. 201 with the vehicle and its owner. Nothing is
 * created and the answer is 200 when the new customer's mobile is already used ({ duplicates }: send again with
 * allowDuplicatePhone: true, or use one of them) or the registration is already in the garage ({ existing }).
 */
export const POST = apiRoute(async (request) => {
  await assertCan("vehicles", "create");
  const body = await readJson(request);
  const input: CustomerVehicleInput = {
    existingCustomerId: typeof body.existingCustomerId === "string" ? body.existingCustomerId : "",
    customer: (body.customer ?? {}) as CustomerVehicleInput["customer"],
    vehicle: (body.vehicle ?? {}) as CustomerVehicleInput["vehicle"],
    allowDuplicatePhone: body.allowDuplicatePhone === true,
  };
  const result = await createCustomerWithVehicle(input);
  if (result.ok && result.data && ("duplicates" in result.data || "existing" in result.data)) return ok(result.data);
  return createdFrom(result);
});
