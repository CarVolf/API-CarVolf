import "server-only";
import { and, asc, count, desc, eq, ilike, inArray, isNull, or, sql } from "drizzle-orm";
import { db } from "@/server/db";
import { garage, garageService, garageSubscription, plan, serviceCategory, serviceMaster } from "@bms-carvolf/database/schema";
import { requirePlatform } from "@/server/auth/session";
import { offsetOf, type ListParams } from "@/lib/list-params";
import { likePattern, UUID_RE, uuidOrUndefined } from "./server";
import { MASTER_STATUSES, type MasterStatus } from "./schemas";

export const SERVICE_SORT = ["name", "category", "price", "minutes", "garages", "overrides", "status"] as const;
export const OVERRIDE_SORT = ["garage", "price", "minutes"] as const;

const LIVE_SUBSCRIPTION = ["trialing", "active", "past_due"] as const;

export type CategoryRow = { id: string; name: string; sortOrder: number; services: number };

export async function listServiceCategories(): Promise<CategoryRow[]> {
  await requirePlatform("service_master");
  return db
    .select({
      id: serviceCategory.id,
      name: serviceCategory.name,
      sortOrder: serviceCategory.sortOrder,
      services: sql<number>`(select count(*)::int from service_master sm where sm.category_id = "service_category"."id")`,
    })
    .from(serviceCategory)
    .orderBy(asc(serviceCategory.sortOrder), asc(serviceCategory.name));
}

export type PlanColumn = { id: string; name: string; isActive: boolean };

export async function listPlanColumns(): Promise<PlanColumn[]> {
  await requirePlatform("service_master");
  return db.select({ id: plan.id, name: plan.name, isActive: plan.isActive }).from(plan).orderBy(asc(plan.sortOrder), asc(plan.name));
}

// Garages offering the service, and those whose own price or time differs from the master.
// Outer columns fully qualified (see vehicle-queries.ts).
const garagesOffering = sql<number>`(select count(distinct gs.garage_id)::int from garage_service gs where gs.service_master_id = "service_master"."id")`;
const garagesOverriding = sql<number>`(select count(distinct gs.garage_id)::int from garage_service gs where gs.service_master_id = "service_master"."id"
  and (gs.price <> "service_master"."default_price" or gs.minutes <> "service_master"."default_minutes" or gs.price_includes_tax))`;
const planIds = sql<string[]>`coalesce((select array_agg(ps.plan_id::text) from plan_service ps where ps.service_id = "service_master"."id"), '{}')`;

export type ServiceRow = {
  id: string;
  categoryId: string;
  categoryName: string;
  name: string;
  description: string | null;
  sacCode: string | null;
  defaultPrice: number;
  defaultMinutes: number;
  taxRate: number;
  status: MasterStatus;
  garages: number;
  overrides: number;
  planIds: string[];
};
export type ServiceFilters = { categoryId?: string; status?: string };

export async function listServices(params: ListParams, filters: ServiceFilters = {}): Promise<{ rows: ServiceRow[]; total: number }> {
  await requirePlatform("service_master");
  const q = params.q?.trim();
  const categoryId = uuidOrUndefined(filters.categoryId);
  const status = filters.status && (MASTER_STATUSES as readonly string[]).includes(filters.status) ? (filters.status as MasterStatus) : undefined;
  const where = and(
    q ? or(ilike(serviceMaster.name, likePattern(q)), ilike(serviceMaster.sacCode, likePattern(q))) : undefined,
    categoryId ? eq(serviceMaster.categoryId, categoryId) : undefined,
    status ? eq(serviceMaster.status, status) : undefined,
  );
  const sortCol =
    {
      name: serviceMaster.name,
      category: serviceCategory.sortOrder,
      price: serviceMaster.defaultPrice,
      minutes: serviceMaster.defaultMinutes,
      garages: garagesOffering,
      overrides: garagesOverriding,
      status: serviceMaster.status,
    }[params.sort?.field ?? "category"] ?? serviceCategory.sortOrder;
  const order = params.sort?.dir === "desc" ? desc(sortCol) : asc(sortCol);
  const [rows, [totalRow]] = await Promise.all([
    db
      .select({
        id: serviceMaster.id,
        categoryId: serviceMaster.categoryId,
        categoryName: serviceCategory.name,
        name: serviceMaster.name,
        description: serviceMaster.description,
        sacCode: serviceMaster.sacCode,
        defaultPrice: serviceMaster.defaultPrice,
        defaultMinutes: serviceMaster.defaultMinutes,
        taxRate: serviceMaster.taxRate,
        status: serviceMaster.status,
        garages: garagesOffering,
        overrides: garagesOverriding,
        planIds,
      })
      .from(serviceMaster)
      .innerJoin(serviceCategory, eq(serviceCategory.id, serviceMaster.categoryId))
      .where(where)
      .orderBy(order, asc(serviceCategory.sortOrder), asc(serviceMaster.name))
      .limit(params.size)
      .offset(offsetOf(params)),
    db.select({ n: count() }).from(serviceMaster).innerJoin(serviceCategory, eq(serviceCategory.id, serviceMaster.categoryId)).where(where),
  ]);
  return { rows, total: totalRow!.n };
}

export async function getService(id: string): Promise<ServiceRow | null> {
  await requirePlatform("service_master");
  if (!UUID_RE.test(id)) return null;
  const [row] = await db
    .select({
      id: serviceMaster.id,
      categoryId: serviceMaster.categoryId,
      categoryName: serviceCategory.name,
      name: serviceMaster.name,
      description: serviceMaster.description,
      sacCode: serviceMaster.sacCode,
      defaultPrice: serviceMaster.defaultPrice,
      defaultMinutes: serviceMaster.defaultMinutes,
      taxRate: serviceMaster.taxRate,
      status: serviceMaster.status,
      garages: garagesOffering,
      overrides: garagesOverriding,
      planIds,
    })
    .from(serviceMaster)
    .innerJoin(serviceCategory, eq(serviceCategory.id, serviceMaster.categoryId))
    .where(eq(serviceMaster.id, id));
  return row ?? null;
}

export type OverrideRow = {
  garageId: string;
  garageName: string;
  garageCode: string;
  garageStatus: string;
  planName: string | null;
  /** The garage-wide price and time (null when only branch rows exist). */
  price: number | null;
  minutes: number | null;
  priceIncludesTax: boolean;
  branchRows: number;
  changed: boolean;
};

/** Garages offering one master service, with their price and time against the master. Read-only. */
export async function listGarageOverrides(
  service: Pick<ServiceRow, "id" | "defaultPrice" | "defaultMinutes">,
  params: ListParams,
  opts: { changedOnly: boolean },
): Promise<{ rows: OverrideRow[]; total: number }> {
  await requirePlatform("service_master");
  const q = params.q?.trim();
  const differs = sql`(${garageService.price} <> ${service.defaultPrice} or ${garageService.minutes} <> ${service.defaultMinutes} or ${garageService.priceIncludesTax})`;
  const changed = sql<boolean>`bool_or(${differs})`;
  const where = and(
    eq(garageService.serviceMasterId, service.id),
    isNull(garage.deletedAt),
    q ? or(ilike(garage.name, likePattern(q)), ilike(garage.code, likePattern(q))) : undefined,
  );
  const price = sql<number | null>`max(${garageService.price}) filter (where ${garageService.branchId} is null)`;
  const minutes = sql<number | null>`max(${garageService.minutes}) filter (where ${garageService.branchId} is null)`;
  const grouped = db
    .select({
      garageId: garageService.garageId,
      garageName: sql<string>`${garage.name}`.as("garage_name"),
      garageCode: sql<string>`${garage.code}`.as("garage_code"),
      garageStatus: sql<string>`${garage.status}::text`.as("garage_status"),
      planName: sql<string | null>`${plan.name}`.as("plan_name"),
      price: price.as("price"),
      minutes: minutes.as("minutes"),
      priceIncludesTax: sql<boolean>`bool_or(${garageService.priceIncludesTax}) filter (where ${garageService.branchId} is null)`.as("price_includes_tax"),
      branchRows: sql<number>`(count(*) filter (where ${garageService.branchId} is not null))::int`.as("branch_rows"),
      changed: changed.as("changed"),
    })
    .from(garageService)
    .innerJoin(garage, eq(garage.id, garageService.garageId))
    .leftJoin(garageSubscription, and(eq(garageSubscription.garageId, garage.id), inArray(garageSubscription.status, [...LIVE_SUBSCRIPTION])))
    .leftJoin(plan, eq(plan.id, garageSubscription.planId))
    .where(where)
    .groupBy(garageService.garageId, garage.name, garage.code, garage.status, plan.name)
    .having(opts.changedOnly ? changed : undefined)
    .as("o");

  const sortCol = { garage: grouped.garageName, price: grouped.price, minutes: grouped.minutes }[params.sort?.field ?? "garage"] ?? grouped.garageName;
  const order = params.sort?.dir === "desc" ? desc(sortCol) : asc(sortCol);
  const [rows, [totalRow]] = await Promise.all([
    db.select().from(grouped).orderBy(order, asc(grouped.garageName)).limit(params.size).offset(offsetOf(params)),
    db.select({ n: count() }).from(grouped),
  ]);
  return {
    rows: rows.map((r) => ({
      ...r,
      // max() over bigint comes back as a string.
      price: r.price == null ? null : Number(r.price),
      minutes: r.minutes == null ? null : Number(r.minutes),
      priceIncludesTax: Boolean(r.priceIncludesTax),
      changed: Boolean(r.changed),
      branchRows: Number(r.branchRows),
    })),
    total: totalRow!.n,
  };
}

/** Services with their plan availability, for the plan matrix. */
export async function listPlanMatrix(params: ListParams, filters: ServiceFilters = {}) {
  return listServices({ ...params, sort: params.sort ?? { field: "category", dir: "asc" } }, filters);
}
