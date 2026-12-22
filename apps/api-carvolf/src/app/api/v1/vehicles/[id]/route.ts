import { ApiError, apiRoute, fromAction, ok, readJson } from "@bms-carvolf/core/server/api/handler";
import { overDefaults } from "@bms-carvolf/core/server/api/forms";
import { assertCan } from "@bms-carvolf/core/server/auth/session";
import { updateVehicle } from "@bms-carvolf/core/features/vehicles/actions";
import { vehicleView } from "@bms-carvolf/core/features/vehicles/api-views";
import { getVehicle } from "@bms-carvolf/core/features/vehicles/queries";
import type { VehicleInput } from "@bms-carvolf/core/features/vehicles/schemas";

const NOT_FOUND = "This vehicle isn't in your garage.";

const idOf = (raw: string | string[] | undefined) => (Array.isArray(raw) ? raw[0] : raw) ?? "";

/** GET /api/v1/vehicles/{id}: the web's vehicle page (vehicles/view). 404 when the vehicle isn't in this garage. */
export const GET = apiRoute(async (_request, _ctx, route) => {
  await assertCan("vehicles", "view");
  const view = await vehicleView(idOf((await route.params).id));
  if (!view) throw new ApiError(404, "not_found", NOT_FOUND);
  return ok(view);
});

type Saved = NonNullable<Awaited<ReturnType<typeof getVehicle>>>["vehicle"];

/** The saved vehicle as the web's edit form holds it: text, "" for nothing. */
function asForm(v: Saved) {
  const text = (value: string | number | null) => (value === null ? "" : String(value));
  return {
    registrationNo: v.registrationNo,
    make: v.make,
    model: v.model,
    variant: text(v.variant),
    variantId: text(v.variantId),
    year: text(v.year),
    fuel: text(v.fuel),
    transmission: text(v.transmission),
    colour: text(v.colour),
    vin: text(v.vin),
    engineNo: text(v.engineNo),
    odometerKm: text(v.odometerKm),
    insuranceProvider: text(v.insuranceProvider),
    insurancePolicyNo: text(v.insurancePolicyNo),
    insuranceExpiry: text(v.insuranceExpiry),
    pucExpiry: text(v.pucExpiry),
    rcExpiry: text(v.rcExpiry),
    warrantyExpiry: text(v.warrantyExpiry),
    nextServiceDue: text(v.nextServiceDue),
    nextServiceKm: text(v.nextServiceKm),
    notes: text(v.notes),
  };
}

/**
 * PATCH /api/v1/vehicles/{id}: Edit Vehicle, through the web's updateVehicle (vehicles/edit). The body holds only the
 * fields to change, as text; "" clears one. Fields left out keep their saved value: updateVehicle itself writes the
 * whole form, so they are filled in here first. Changing the make, model or variant without a `variantId` drops the
 * Vehicle Master link. The owner isn't changed here. A registration another vehicle in the garage has answers 200
 * with { existing } and saves nothing.
 */
export const PATCH = apiRoute(async (request, _ctx, route) => {
  await assertCan("vehicles", "edit");
  const id = idOf((await route.params).id);
  const body = await readJson(request);
  const found = await getVehicle(id);
  if (!found) throw new ApiError(404, "not_found", NOT_FOUND);

  const before = asForm(found.vehicle);
  const next = overDefaults(before, body);
  const renamed = next.make !== before.make || next.model !== before.model || next.variant !== before.variant;
  if (renamed && !("variantId" in body)) next.variantId = "";
  // The schema takes a code or nothing for these two, not "".
  const input: VehicleInput = { ...next, fuel: next.fuel || undefined, transmission: next.transmission || undefined };
  return fromAction(await updateVehicle(id, input));
});
