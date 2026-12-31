import "server-only";
import { and, count, desc, eq, isNull } from "drizzle-orm";
import { activityLog, appointment, branch, city, customer, customerAccountVehicle, customerLink, garage } from "@bms-carvolf/database/schema";
import { liveInGarage } from "@bms-carvolf/database/scope";
import { formatDateTime } from "@bms-carvolf/utils/format";
import { appointmentStatus as STATUS_TAGS } from "../../config/status";
import { registrationKey } from "../../lib/numbering";
import type { AuditAction } from "../../server/audit";
import { ApiError } from "../../server/api/handler";
import { ownKey } from "../../server/api/idempotency";
import type { Customer, RegisteredCustomer } from "../../server/customer/auth";
import { emailHash } from "../../server/customer/codes";
import { db } from "../../server/db";
import type { DbOrTx, Tx } from "../../server/db/types";
import { limit, RATE_LIMITS, tooManyMessage, type LimitRule } from "../../server/rate-limit";
import { bookingCalendar } from "../appointments/queries";
import { canBecome, closedReason, istInstant, slotSchema, type AppointmentStatus } from "../appointments/schemas";
import { notify } from "../notifications/notify";
import { ownVehicle } from "./account";
import { bookableGarage, garageIfBookable, servicesAt, servicesFor, type Bookable } from "./garages";
import { lockAccount } from "./lock";
import { indiaTime, MAX_APPOINTMENTS, MAX_OPEN_REQUESTS, type BookingValues } from "./schemas";

/*
 * The customer's side of registrations and appointments. The status rules are the garage's own
 * (features/appointments/schemas.ts): a request is always `requested`, only the garage confirms, and a
 * closed appointment never reopens.
 *
 * A customer reaches an appointment only through their own registration (customer_link), never through
 * the garage's customer record: a mobile number the garage already knows shows them nothing.
 */

const NOT_FOUND = "This appointment was not found.";
const refuse = (message: string) => new ApiError(409, "rejected", message);
type AppointmentRow = typeof appointment.$inferSelect;

/** Statuses with something still to happen, by the shared rules. */
export const OPEN_STATUSES = appointment.status.enumValues.filter((s): s is AppointmentStatus => canBecome(s, "cancelled"));

/** activity_log for something a customer did. They aren't a staff user, so there is no actor id. */
async function logCustomerActivity(tx: Tx, garageId: string, entry: { action: AuditAction; entityType: string; entityId: string; summary: string }) {
  await tx.insert(activityLog).values({ garageId, actorId: null, actorLabel: "Customer (CarVolf app)", ...entry });
}

/**
 * Counts towards a daily limit in this transaction: a refused or failed request takes nothing. A
 * customer's limits are kept by email: deleting the account or typing another mobile number doesn't start them again.
 */
async function countToday(tx: Tx, key: string, rule: LimitRule, message: (retryAfter: number) => string) {
  const r = await limit(key, rule, tx);
  if (!r.allowed) throw new ApiError(429, "rate_limited", message(r.retryAfter), undefined, { "retry-after": String(r.retryAfter) });
}

// ---------- Registering ----------

/** The customer's registration with this garage, made now if there is none. Refused if the garage declined or removed them. */
async function ensureLink(tx: Tx, c: Customer, g: Bookable, vehicleId: string | null) {
  const [made] = await tx.insert(customerLink).values({ garageId: g.id, customerAccountId: c.id, accountVehicleId: vehicleId }).onConflictDoNothing().returning();
  if (made) {
    await logCustomerActivity(tx, g.id, { action: "create", entityType: "customer_link", entityId: made.id, summary: `${c.name} registered in the CarVolf app` });
    await notify(tx, { user: null, garage: { id: g.id } }, { event: "registration_requested", title: "New customer registration", body: `${c.name} chose your garage in the CarVolf app.`, module: "appointments", entityType: "customer_link", entityId: made.id });
    return { link: made, isNew: true };
  }
  const [link] = await tx.select().from(customerLink).where(and(eq(customerLink.garageId, g.id), eq(customerLink.customerAccountId, c.id))).for("update");
  if (!link || link.status === "declined" || link.status === "revoked") throw refuse("This garage isn't taking requests from your account. Call the garage.");
  // They registered without a car, or removed it since: staff add this one when they accept.
  if (link.status === "requested" && !link.accountVehicleId && vehicleId) {
    await tx.update(customerLink).set({ accountVehicleId: vehicleId }).where(and(eq(customerLink.id, link.id), eq(customerLink.garageId, g.id)));
  }
  return { link, isNew: false };
}

export async function registerWithGarage(c: Customer, garageId: string, vehicleId: string | null) {
  return db.transaction(async (tx) => {
    await lockAccount(tx, c.id);
    const g = await bookableGarage(tx, garageId);
    if (vehicleId && !(await ownVehicle(tx, c, vehicleId))) throw refuse("Choose a vehicle.");
    const { link, isNew } = await ensureLink(tx, c, g, vehicleId);
    if (isNew) await countToday(tx, `customer-registrations:email:${emailHash(c.email)}`, RATE_LIMITS.customerRegistrationsCustomerDay, (s) => tooManyMessage(s, "registrations"));
    return { created: isNew, registration: { garageId, status: link.status as "requested" | "linked" } };
  });
}

// ---------- Requesting ----------

export async function requestAppointment(c: RegisteredCustomer, v: BookingValues, idempotencyKey: string): Promise<AppointmentView> {
  const key = ownKey({ principal: "customer", principalId: c.id }, idempotencyKey);
  const id = await db.transaction(async (tx) => {
    await lockAccount(tx, c.id);
    // The first try saved it but its answer was lost: this is the retry (server/api/idempotency.ts).
    const [before] = await tx.select({ id: appointment.id }).from(appointment).where(and(eq(appointment.garageId, v.garageId), eq(appointment.idempotencyKey, key)));
    if (before) return before.id;

    const g = await bookableGarage(tx, v.garageId);
    const at = v.branchId ? g.branches.find((b) => b.id === v.branchId) : g.branches[0];
    if (!at) throw refuse("This branch no longer takes bookings. Choose another.");
    const car = await ownVehicle(tx, c, v.vehicleId);
    if (!car) throw refuse("Choose a vehicle.");

    const offered = servicesAt(await servicesFor(tx, [g]), at);
    const services = offered.filter((s) => v.serviceIds.includes(s.id));
    if (services.length !== v.serviceIds.length) throw refuse("A service you chose isn't offered at this branch. Choose again.");
    if (offered.length) {
      if (!services.length) throw refuse("Choose at least one service.");
    } else if (!v.problem) throw refuse("Describe the problem.");
    else if (v.problem.length < 10) throw refuse("Add a little more detail.");

    const [date, time] = v.preferredTime.split("T") as [string, string];
    const slot = slotSchema.safeParse({ date, time });
    if (!slot.success) throw refuse(slot.error.issues[0]!.message);
    const { hours, holidays } = await bookingCalendar(g.id, at.id, tx);
    const closed = closedReason(hours, holidays, date, time);
    if (closed) throw refuse(`${closed} Choose another time.`);

    // tenant-scope: this customer's own requests at every garage
    const [waiting] = await tx
      .select({ n: count() })
      .from(appointment)
      .innerJoin(customerLink, eq(customerLink.id, appointment.customerLinkId))
      .where(and(eq(customerLink.customerAccountId, c.id), eq(appointment.status, "requested")));
    if (waiting!.n >= MAX_OPEN_REQUESTS) throw refuse(`You have ${MAX_OPEN_REQUESTS} requests waiting for an answer. Cancel one, or wait for a garage to reply.`);

    const { link } = await ensureLink(tx, c, g, car.id);
    await countToday(tx, `customer-requests:email:${emailHash(c.email)}`, RATE_LIMITS.customerRequestsCustomerDay, (s) => tooManyMessage(s, "requests"));
    await countToday(tx, `customer-requests:garage:${g.id}`, RATE_LIMITS.customerRequestsGarageDay, () => "This garage has too many requests today. Call it, or try again tomorrow.");

    // The garage's record, once staff linked one. It may have gone since (customer_link has no foreign key to it).
    const [record] = link.status === "linked" && link.customerId ? await tx.select({ id: customer.id }).from(customer).where(liveInGarage(customer, g.id, eq(customer.id, link.customerId))) : [];
    const when = istInstant(date, time);
    const vehicleName = `${car.make} ${car.model}`;
    const [row] = await tx
      .insert(appointment)
      .values({
        garageId: g.id,
        branchId: at.id,
        status: "requested",
        bookedVia: "customer_app",
        customerLinkId: link.id,
        customerId: record?.id ?? null,
        contactName: c.name,
        contactPhone: c.phone,
        registrationNo: car.registrationNo,
        vehicleName,
        services: services.map((s) => s.name),
        problem: v.problem,
        requestedFor: when,
        scheduledFor: when,
        idempotencyKey: key,
      })
      .returning({ id: appointment.id });
    await logCustomerActivity(tx, g.id, { action: "create", entityType: "appointment", entityId: row!.id, summary: `${c.name} asked for ${formatDateTime(when)} in the CarVolf app` });
    await notify(tx, { user: null, garage: { id: g.id } }, { event: "appointment_requested", title: "New appointment request", body: `${c.name}, ${vehicleName}, ${formatDateTime(when)}. Confirm or decline it.`, module: "appointments", branchId: at.id, entityType: "appointment", entityId: row!.id });
    return row!.id;
  });
  return getAppointment(c, id);
}

// ---------- Cancelling ----------

/** Cancels a row this transaction has locked, by the shared status rules. */
export async function closeAsCustomer(tx: Tx, a: AppointmentRow, reason: string): Promise<void> {
  if (!canBecome(a.status, "cancelled")) throw refuse(`This appointment is already ${STATUS_TAGS[a.status].label.toLowerCase()}.`);
  await tx
    .update(appointment)
    .set({ status: "cancelled", closedAt: new Date(), closedReason: reason, closedBy: "customer" })
    .where(and(eq(appointment.id, a.id), eq(appointment.garageId, a.garageId)));
  await logCustomerActivity(tx, a.garageId, { action: "status_change", entityType: "appointment", entityId: a.id, summary: `${a.contactName} cancelled their appointment on ${formatDateTime(a.scheduledFor)}: ${reason}` });
}

export async function cancelAppointment(c: Customer, id: string, reason: string): Promise<AppointmentView> {
  await db.transaction(async (tx) => {
    // tenant-scope: this customer's own appointment, through their registration
    const [row] = await tx
      .select({ a: appointment })
      .from(appointment)
      .innerJoin(customerLink, eq(customerLink.id, appointment.customerLinkId))
      .where(and(eq(appointment.id, id), eq(customerLink.customerAccountId, c.id)))
      .for("update", { of: appointment });
    if (!row) throw new ApiError(404, "not_found", NOT_FOUND);
    await closeAsCustomer(tx, row.a, reason);
  });
  return getAppointment(c, id);
}

// ---------- Reading ----------

// tenant-scope: this customer's own appointments at every garage, through their registrations
function own(conn: DbOrTx, c: Customer, id?: string) {
  return conn
    .select({
      id: appointment.id,
      status: appointment.status,
      registrationNo: appointment.registrationNo,
      vehicleName: appointment.vehicleName,
      services: appointment.services,
      problem: appointment.problem,
      requestedFor: appointment.requestedFor,
      scheduledFor: appointment.scheduledFor,
      confirmedAt: appointment.confirmedAt,
      closedAt: appointment.closedAt,
      closedReason: appointment.closedReason,
      closedBy: appointment.closedBy,
      createdAt: appointment.createdAt,
      garageId: garage.id,
      garageName: garage.name,
      garagePhone: garage.phone,
      branchPhone: branch.phone,
      address: branch.addressLine1,
      area: branch.addressLine2,
      city: city.name,
    })
    .from(appointment)
    .innerJoin(customerLink, eq(customerLink.id, appointment.customerLinkId))
    .innerJoin(garage, eq(garage.id, appointment.garageId))
    .innerJoin(branch, eq(branch.id, appointment.branchId))
    .leftJoin(city, eq(city.id, branch.cityId))
    .where(and(eq(customerLink.customerAccountId, c.id), id ? eq(appointment.id, id) : undefined))
    .orderBy(desc(appointment.createdAt), desc(appointment.id))
    .limit(MAX_APPOINTMENTS);
}
type OwnRow = Awaited<ReturnType<typeof own>>[number];

/**
 * Listed field by field, so a column added to the table never reaches customers by itself. A decline
 * reason is meant for them (the garage's screen says so). When the garage cancels, its reason is a note
 * to itself ("Customer went elsewhere"), so they see only that the garage cancelled.
 */
function view(a: OwnRow, cars: Map<string, string>) {
  const registration = a.registrationNo ? registrationKey(a.registrationNo) : "";
  const byCustomer = a.status === "cancelled" && a.closedBy === "customer";
  return {
    id: a.id,
    garage: { id: a.garageId, name: a.garageName, area: a.area ?? "", city: a.city ?? "", address: a.address ?? "", phone: a.branchPhone ?? a.garagePhone ?? "" },
    /** As booked. `id` is null once they remove the vehicle from their account. */
    vehicle: { id: cars.get(registration) ?? null, registration, name: a.vehicleName ?? "" },
    services: a.services,
    problem: a.problem,
    requestedFor: indiaTime(a.requestedFor),
    status: a.status,
    requestedAt: indiaTime(a.createdAt),
    confirmedFor: a.confirmedAt ? indiaTime(a.scheduledFor) : null,
    confirmedAt: a.confirmedAt ? indiaTime(a.confirmedAt) : null,
    closedAt: a.closedAt ? indiaTime(a.closedAt) : null,
    cancelledBy: a.status === "cancelled" ? (byCustomer ? ("customer" as const) : ("garage" as const)) : null,
    cancelReason: byCustomer ? a.closedReason : null,
    declineReason: a.status === "declined" ? a.closedReason : null,
  };
}
export type AppointmentView = ReturnType<typeof view>;

async function carsOf(c: Customer): Promise<Map<string, string>> {
  const rows = await db.select({ id: customerAccountVehicle.id, key: customerAccountVehicle.registrationKey }).from(customerAccountVehicle).where(eq(customerAccountVehicle.customerAccountId, c.id));
  return new Map(rows.map((r) => [r.key, r.id]));
}

/** Newest request first. */
export async function listAppointments(c: Customer): Promise<AppointmentView[]> {
  const [rows, cars] = await Promise.all([own(db, c), carsOf(c)]);
  return rows.map((r) => view(r, cars));
}

export async function getAppointment(c: Customer, id: string): Promise<AppointmentView> {
  const [[row], cars] = await Promise.all([own(db, c, id), carsOf(c)]);
  if (!row) throw new ApiError(404, "not_found", NOT_FOUND);
  return view(row, cars);
}

/** The garage they asked last, while it still takes bookings. */
export async function recentGarage(c: Customer) {
  // tenant-scope: this customer's own latest appointment, through their registration
  const [last] = await db
    .select({ garageId: appointment.garageId })
    .from(appointment)
    .innerJoin(customerLink, eq(customerLink.id, appointment.customerLinkId))
    .innerJoin(garage, eq(garage.id, appointment.garageId))
    .where(and(eq(customerLink.customerAccountId, c.id), isNull(garage.deletedAt)))
    .orderBy(desc(appointment.createdAt), desc(appointment.id))
    .limit(1);
  return last ? garageIfBookable(last.garageId) : null;
}
