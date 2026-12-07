"use server";

import { and, eq } from "drizzle-orm";
import { db } from "@/server/db";
import { city, customer, vehicle, vehicleOwnership, vehicleVariant } from "@bms-carvolf/database/schema";
import { allocateNumber } from "@/server/db/sequence";
import { logActivity } from "@/server/audit";
import { assertCan, ForbiddenError } from "@/server/auth/session";
import { liveInGarage } from "@bms-carvolf/database/scope";
import { fieldErrorsFrom, type ActionResult } from "@/lib/action";
import { registrationKey } from "@/lib/numbering";
import { getVehicleMaster, type VehicleMasterOptions } from "@/features/master/vehicle-master";
import { getLocationOptions, type LocationOptions } from "@/features/master/locations";
import { findVehicleByRegistration } from "@/features/vehicles/queries";
import { newQrToken } from "@/features/vehicles/qr-token";
import { vehicleOptionErrors } from "@/features/master/vehicle-option-check";
import { findCustomersByPhone } from "./queries";
import { customerVehicleSchema, newCustomerSchema, type CustomerVehicleInput, type CustomerVehicleResult } from "./customer-vehicle-schema";

type Duplicates = { duplicates: { id: string; name: string; code: string }[] };
type Existing = { existing: { id: string; registrationNo: string; make: string; model: string; ownerName: string } };

function forbidden(err: unknown): ActionResult<never> {
  if (err instanceof ForbiddenError) return { ok: false, message: err.message };
  throw err;
}

function isUniqueViolation(err: unknown): boolean {
  const e = err as { code?: string; cause?: { code?: string } };
  return e?.code === "23505" || e?.cause?.code === "23505";
}

/** Vehicle master and locations for the form when it opens as a sheet inside another screen. */
export async function customerVehicleFormOptions(): Promise<ActionResult<{ master: VehicleMasterOptions; locations: LocationOptions }>> {
  try {
    await assertCan("vehicles", "view");
  } catch (err) {
    return forbidden(err);
  }
  const [master, locations] = await Promise.all([getVehicleMaster(), getLocationOptions()]);
  return { ok: true, data: { master, locations } };
}

/**
 * Add Customer & Vehicle in one transaction: a new customer (or the existing one picked by
 * name) and their vehicle, with its ownership record and both activity entries. A mobile number
 * another customer already uses, or a registration already in the garage, comes back first so
 * the person can decide.
 */
export async function createCustomerWithVehicle(input: CustomerVehicleInput): Promise<ActionResult<CustomerVehicleResult | Duplicates | Existing>> {
  const addingCustomer = !input?.existingCustomerId;
  let ctx;
  try {
    ctx = await assertCan("vehicles", "create");
    if (addingCustomer) await assertCan("customers", "create");
  } catch (err) {
    return forbidden(err);
  }
  const parsed = customerVehicleSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error) };
  const { existingCustomerId, vehicle: v, allowDuplicatePhone } = parsed.data;
  const g = ctx.garage.id;

  let owner: { id: string; name: string; code: string; phone: string } | null = null;
  const c = addingCustomer ? newCustomerSchema.parse(parsed.data.customer) : null;
  if (existingCustomerId) {
    const [row] = await db
      .select({ id: customer.id, name: customer.name, code: customer.code, phone: customer.phone })
      .from(customer)
      .where(liveInGarage(customer, g, eq(customer.id, existingCustomerId)));
    if (!row) return { ok: false, message: "That customer is no longer available. Search again.", fieldErrors: { "customer.name": ["Search for the customer again."] } };
    owner = row;
  } else if (c) {
    const [inState] = await db.select({ id: city.id }).from(city).where(and(eq(city.id, c.cityId), eq(city.stateId, c.stateId)));
    if (!inState) return { ok: false, message: "Check the highlighted fields.", fieldErrors: { "customer.cityId": ["Choose a city in the selected state."] } };
    if (!allowDuplicatePhone) {
      const duplicates = await findCustomersByPhone(g, c.phone);
      if (duplicates.length) return { ok: true, data: { duplicates } };
    }
  }

  const optionErrors = await vehicleOptionErrors({ fuel: v.fuel, transmission: v.transmission });
  if (optionErrors) {
    const fieldErrors = Object.fromEntries(Object.entries(optionErrors).map(([k, m]) => [`vehicle.${k}`, m]));
    return { ok: false, message: "Check the highlighted fields.", fieldErrors };
  }
  const existing = await findVehicleByRegistration(g, v.registrationNo);
  if (existing) return { ok: true, data: { existing } };
  const [variant] = v.variantId ? await db.select({ id: vehicleVariant.id, modelId: vehicleVariant.modelId }).from(vehicleVariant).where(eq(vehicleVariant.id, v.variantId)) : [];

  try {
    const result = await db.transaction(async (tx) => {
      if (c) {
        const code = await allocateNumber(tx, { garageId: g, garageCode: ctx.garage.code, kind: "customer" });
        const [row] = await tx
          .insert(customer)
          .values({
            garageId: g,
            code,
            createdBy: ctx.user.id,
            name: c.name,
            type: c.type,
            companyName: c.type === "business" ? (c.companyName ?? null) : null,
            gstin: c.type === "business" ? (c.gstin ?? null) : null,
            phone: c.phone,
            whatsapp: c.whatsappSame ? c.phone : (c.whatsapp ?? c.phone),
            email: c.email ?? null,
            dateOfBirth: c.dateOfBirth ?? null,
            gender: c.gender ?? null,
            preferredChannel: c.preferredChannel,
            addressLine1: c.addressLine1 ?? null,
            stateId: c.stateId,
            cityId: c.cityId,
            pincode: c.pincode ?? null,
          })
          .returning({ id: customer.id, name: customer.name, code: customer.code, phone: customer.phone });
        await logActivity(tx, ctx, { action: "create", entityType: "customer", entityId: row!.id, summary: `Added customer ${c.name} (${code})` });
        owner = row!;
      }
      const o = owner!;
      const [veh] = await tx
        .insert(vehicle)
        .values({
          garageId: g,
          customerId: o.id,
          qrToken: newQrToken(),
          createdBy: ctx.user.id,
          registrationNo: v.registrationNo,
          registrationKey: registrationKey(v.registrationNo),
          make: v.make,
          model: v.model,
          variant: v.variant ?? null,
          variantId: variant?.id ?? null,
          year: v.year ?? null,
          fuel: v.fuel,
          transmission: v.transmission ?? null,
          colour: v.colour ?? null,
          vin: v.vin ?? null,
          engineNo: v.engineNo ?? null,
          odometerKm: v.odometerKm,
        })
        .returning({ id: vehicle.id });
      await tx.insert(vehicleOwnership).values({ garageId: g, vehicleId: veh!.id, customerId: o.id, changedBy: ctx.user.id });
      await logActivity(tx, ctx, { action: "create", entityType: "vehicle", entityId: veh!.id, summary: `Added ${v.registrationNo} (${v.make} ${v.model}) for ${o.name}` });
      return {
        customerId: o.id,
        customerName: o.name,
        customerCode: o.code,
        customerPhone: o.phone,
        vehicleId: veh!.id,
        registrationNo: v.registrationNo,
        make: v.make,
        model: v.model,
        modelId: variant?.modelId ?? null,
        odometerKm: v.odometerKm,
      } satisfies CustomerVehicleResult;
    });
    return {
      ok: true,
      data: result,
      message: c ? `${result.customerName} (${result.customerCode}) and ${result.registrationNo} added.` : `${result.registrationNo} added for ${result.customerName}.`,
    };
  } catch (err) {
    if (isUniqueViolation(err)) return { ok: false, message: "This registration is already in your garage.", fieldErrors: { "vehicle.registrationNo": ["This registration is already in your garage."] } };
    throw err;
  }
}
