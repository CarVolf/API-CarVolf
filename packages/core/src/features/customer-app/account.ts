import "server-only";
import { and, count, desc, eq, inArray } from "drizzle-orm";
import { apiIdempotency, appointment, customerAccount, customerAccountVehicle, customerLink } from "@bms-carvolf/database/schema";
import { registrationKey } from "../../lib/numbering";
import { ApiError } from "../../server/api/handler";
import type { Customer } from "../../server/customer/auth";
import { dropCode } from "../../server/customer/codes";
import { db } from "../../server/db";
import type { Tx } from "../../server/db/types";
import { closeAsCustomer, OPEN_STATUSES } from "./appointments";
import { ACCOUNT_DELETED, fuelCode, fuelName, MAX_VEHICLES, type VehicleValues } from "./schemas";
import { lockAccount } from "./lock";

/*
 * A customer's own account and vehicles. Every query filters by the account from the token; an id
 * that belongs to someone else reads as one that doesn't exist.
 */

const VEHICLE_GONE = "This vehicle is no longer in your account.";
const refuse = (message: string) => new ApiError(409, "rejected", message);

/** `mobile` is the ten digits, as the apps show it. */
export const accountView = (c: Customer) => ({ state: c.name ? ("signed_in" as const) : ("needs_details" as const), customer: { mobile: c.phone.replace(/^\+91/, ""), name: c.name } });

export async function saveName(c: Customer, name: string) {
  await db.update(customerAccount).set({ name }).where(eq(customerAccount.id, c.id));
  return accountView({ ...c, name });
}

/**
 * Removes the account: sign-in, sessions, vehicles and garage registrations (cascades), stored answers
 * and any waiting code. Open appointments are cancelled first, while the link that finds them exists.
 * What a garage recorded itself, appointments included, stays with the garage.
 */
export async function deleteAccount(c: Customer): Promise<void> {
  await db.transaction(async (tx) => {
    await lockAccount(tx, c.id);
    // Links before appointments: the order staff take them in when they accept a registration.
    // tenant-scope: this customer's registrations at every garage
    const links = await tx.select({ id: customerLink.id }).from(customerLink).where(eq(customerLink.customerAccountId, c.id)).orderBy(customerLink.id).for("update");
    if (links.length) {
      // tenant-scope: this customer's own appointments, through their registrations
      const open = await tx.select().from(appointment).where(and(inArray(appointment.customerLinkId, links.map((l) => l.id)), inArray(appointment.status, OPEN_STATUSES))).orderBy(appointment.id).for("update");
      for (const a of open) await closeAsCustomer(tx, a, ACCOUNT_DELETED);
    }
    // tenant-scope: this customer's own stored answers
    await tx.delete(apiIdempotency).where(and(eq(apiIdempotency.principal, "customer"), eq(apiIdempotency.principalId, c.id)));
    await tx.delete(customerAccount).where(eq(customerAccount.id, c.id));
  });
  await dropCode(c.phone);
}

// ---------- Vehicles ----------

type VehicleRow = typeof customerAccountVehicle.$inferSelect;
/** `registration` without spaces or hyphens, as the apps store it. */
const vehicleView = (v: VehicleRow) => ({ id: v.id, registration: v.registrationKey, make: v.make, model: v.model, fuel: fuelName(v.fuel) });

/** Newest first. Which one is current isn't kept yet: customer-api-v1.md §7. */
export async function listVehicles(c: Customer) {
  const rows = await db.select().from(customerAccountVehicle).where(eq(customerAccountVehicle.customerAccountId, c.id)).orderBy(desc(customerAccountVehicle.createdAt), desc(customerAccountVehicle.id));
  return rows.map(vehicleView);
}

export async function addVehicle(c: Customer, v: VehicleValues) {
  return db.transaction(async (tx) => {
    await lockAccount(tx, c.id);
    const [have] = await tx.select({ n: count() }).from(customerAccountVehicle).where(eq(customerAccountVehicle.customerAccountId, c.id));
    if (have!.n >= MAX_VEHICLES) throw refuse(`You can keep up to ${MAX_VEHICLES} vehicles. Remove one first.`);
    const [row] = await tx
      .insert(customerAccountVehicle)
      .values({ customerAccountId: c.id, registrationNo: v.registration, registrationKey: registrationKey(v.registration), make: v.make, model: v.model, fuel: fuelCode(v.fuel) })
      .onConflictDoNothing()
      .returning();
    if (!row) throw refuse("You have already added this vehicle.");
    return vehicleView(row);
  });
}

export async function removeVehicle(c: Customer, id: string): Promise<void> {
  await db.transaction(async (tx) => {
    await lockAccount(tx, c.id);
    const car = await ownVehicle(tx, c, id);
    if (!car) throw new ApiError(404, "not_found", VEHICLE_GONE);
    // tenant-scope: this customer's own appointments, through their registrations
    const open = await tx
      .select({ registrationNo: appointment.registrationNo })
      .from(appointment)
      .innerJoin(customerLink, eq(customerLink.id, appointment.customerLinkId))
      .where(and(eq(customerLink.customerAccountId, c.id), inArray(appointment.status, OPEN_STATUSES)));
    if (open.some((a) => a.registrationNo && registrationKey(a.registrationNo) === car.registrationKey)) throw refuse("This vehicle has an appointment. Cancel the appointment first.");
    await tx.delete(customerAccountVehicle).where(and(eq(customerAccountVehicle.id, id), eq(customerAccountVehicle.customerAccountId, c.id)));
  });
}

export async function ownVehicle(tx: Tx, c: Customer, id: string): Promise<VehicleRow | null> {
  const [row] = await tx.select().from(customerAccountVehicle).where(and(eq(customerAccountVehicle.id, id), eq(customerAccountVehicle.customerAccountId, c.id)));
  return row ?? null;
}
