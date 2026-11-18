import "server-only";
import { and, asc, count, desc, eq, ilike, inArray, isNull, max, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/server/db";
import { activityLog, city, customer, invoice, job, state, vehicle } from "@/server/db/schema";
import { liveInGarage } from "@/server/db/scope";
import { requireModule, type GarageContext } from "@/server/auth/session";
import { registrationKey } from "@/lib/numbering";
import { offsetOf, type ListParams } from "@/lib/list-params";

export const CUSTOMER_SORT = ["name", "code", "created", "visit"] as const;
const OPEN_STAGES = ["checked_in", "inspection", "estimate", "in_service", "quality_check", "ready_for_delivery"] as const;

export type CustomerRow = {
  id: string;
  code: string;
  name: string;
  companyName: string | null;
  type: "individual" | "business" | "fleet";
  phone: string;
  city: string | null;
  vehicles: number;
  lastVisit: string | null;
  lifetimeSpend: number;
};

export type CustomerListFilters = { type?: string };

export async function listCustomers(params: ListParams, filters: CustomerListFilters = {}, scope?: GarageContext) {
  const ctx = scope ?? (await requireModule("customers"));
  const g = ctx.garage.id;
  const q = params.q?.trim();
  // Search by name, code, phone digits, or a vehicle registration.
  const search = q
    ? or(
        ilike(customer.name, `%${q}%`),
        ilike(customer.code, `%${q}%`),
        ilike(customer.phone, `%${q.replace(/\D/g, "") || q}%`),
        inArray(
          customer.id,
          db
            .select({ id: vehicle.customerId })
            .from(vehicle)
            .where(and(eq(vehicle.garageId, g), ilike(vehicle.registrationKey, `%${registrationKey(q)}%`))),
        ),
      )
    : undefined;
  const typeFilter = filters.type && ["individual", "business", "fleet"].includes(filters.type) ? eq(customer.type, filters.type as "individual") : undefined;
  const where = liveInGarage(customer, g, search as SQL | undefined, typeFilter);

  // Per-row figures are correlated subqueries, so they run only for the rows on the page (indexed by
  // customer). Sorting by last visit needs the figure for every customer, so that sort keeps the
  // garage-wide aggregate.
  const vehiclesOf = sql<number>`(select count(*) from ${vehicle} where ${vehicle.garageId} = ${g} and ${vehicle.customerId} = "customer"."id" and ${vehicle.deletedAt} is null)::int`;
  const spendOf = sql<number>`(select coalesce(sum(${invoice.total}), 0) from ${invoice} where ${invoice.garageId} = ${g} and ${invoice.customerId} = "customer"."id" and ${invoice.status} = 'issued')::bigint`;
  const sortByVisit = params.sort?.field === "visit";
  const visitsSq = db
    .select({ customerId: job.customerId, last: max(job.checkedInAt).as("last") })
    .from(job)
    .where(eq(job.garageId, g))
    .groupBy(job.customerId)
    .as("j");
  const lastVisitOf = sortByVisit
    ? visitsSq.last
    : sql<Date | string | null>`(select max(${job.checkedInAt}) from ${job} where ${job.garageId} = ${g} and ${job.customerId} = "customer"."id")`;

  const sortCol =
    { name: customer.name, code: customer.code, created: customer.createdAt, visit: visitsSq.last }[params.sort?.field ?? "created"] ?? customer.createdAt;
  const order = params.sort ? (params.sort.dir === "desc" ? desc(sortCol) : asc(sortCol)) : desc(customer.createdAt);

  const page = db
    .select({
      id: customer.id,
      code: customer.code,
      name: customer.name,
      companyName: customer.companyName,
      type: customer.type,
      phone: customer.phone,
      city: city.name,
      vehicles: vehiclesOf,
      lastVisit: lastVisitOf,
      lifetimeSpend: spendOf,
    })
    .from(customer)
    .leftJoin(city, eq(customer.cityId, city.id))
    .$dynamic();
  const rowsQuery = (sortByVisit ? page.leftJoin(visitsSq, eq(visitsSq.customerId, customer.id)) : page)
    .where(where)
    .orderBy(order, asc(customer.id))
    .limit(params.size)
    .offset(offsetOf(params));

  const [rows, [{ total }]] = await Promise.all([
    rowsQuery,
    db.select({ total: count() }).from(customer).where(where),
  ]);

  return {
    rows: rows.map((r) => ({ ...r, lifetimeSpend: Number(r.lifetimeSpend), lastVisit: r.lastVisit ? new Date(r.lastVisit).toISOString() : null })) as CustomerRow[],
    total,
  };
}

export async function customerStats() {
  const ctx = await requireModule("customers");
  const g = ctx.garage.id;
  const [[all], [inWorkshop], [multi]] = await Promise.all([
    db.select({ n: count() }).from(customer).where(liveInGarage(customer, g)),
    db
      .select({ n: sql<number>`count(distinct ${job.customerId})::int` })
      .from(job)
      .where(and(eq(job.garageId, g), inArray(job.stage, [...OPEN_STAGES]))),
    db
      .select({ n: count() })
      .from(
        db
          .select({ c: vehicle.customerId })
          .from(vehicle)
          .where(and(eq(vehicle.garageId, g), isNull(vehicle.deletedAt)))
          .groupBy(vehicle.customerId)
          .having(sql`count(*) > 1`)
          .as("m"),
      ),
  ]);
  return { total: all!.n, inWorkshop: inWorkshop!.n, multiVehicle: multi!.n };
}

export async function getCustomer(id: string) {
  const ctx = await requireModule("customers");
  const g = ctx.garage.id;
  const [row] = await db
    .select({
      customer,
      cityName: city.name,
      stateName: state.name,
    })
    .from(customer)
    .leftJoin(city, eq(customer.cityId, city.id))
    .leftJoin(state, eq(customer.stateId, state.id))
    .where(and(eq(customer.id, id), eq(customer.garageId, g)));
  if (!row) return null;

  const [vehicles, jobs, [spend], activity] = await Promise.all([
    db
      .select({
        id: vehicle.id,
        registrationNo: vehicle.registrationNo,
        make: vehicle.make,
        model: vehicle.model,
        variant: vehicle.variant,
        fuel: vehicle.fuel,
        year: vehicle.year,
        status: vehicle.status,
        insuranceExpiry: vehicle.insuranceExpiry,
        pucExpiry: vehicle.pucExpiry,
      })
      .from(vehicle)
      .where(and(eq(vehicle.garageId, g), eq(vehicle.customerId, id), isNull(vehicle.deletedAt)))
      .orderBy(asc(vehicle.registrationNo)),
    db
      .select({ id: job.id, jobNumber: job.jobNumber, stage: job.stage, checkedInAt: job.checkedInAt, complaint: job.complaint })
      .from(job)
      .where(and(eq(job.garageId, g), eq(job.customerId, id)))
      .orderBy(desc(job.checkedInAt))
      .limit(50),
    db
      .select({ total: sql<number>`coalesce(sum(${invoice.total}), 0)::bigint` })
      .from(invoice)
      .where(and(eq(invoice.garageId, g), eq(invoice.customerId, id), eq(invoice.status, "issued"))),
    db
      .select({ id: activityLog.id, action: activityLog.action, summary: activityLog.summary, actor: activityLog.actorLabel, at: activityLog.createdAt })
      .from(activityLog)
      .where(and(eq(activityLog.garageId, g), eq(activityLog.entityType, "customer"), eq(activityLog.entityId, id)))
      .orderBy(desc(activityLog.createdAt))
      .limit(20),
  ]);

  return { ...row, vehicles, jobs, totalSpent: Number(spend?.total ?? 0), activity };
}

/** Other live customers in this garage with the same phone (duplicates are flagged, not blocked). */
export async function findCustomersByPhone(garageId: string, phone: string, excludeId?: string) {
  const rows = await db
    .select({ id: customer.id, name: customer.name, code: customer.code })
    .from(customer)
    .where(liveInGarage(customer, garageId, eq(customer.phone, phone)))
    .limit(5);
  return rows.filter((r) => r.id !== excludeId);
}
