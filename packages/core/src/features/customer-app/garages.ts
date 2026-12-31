import "server-only";
import { and, asc, desc, eq, exists, gte, ilike, inArray, isNull, or, sql, type SQL } from "drizzle-orm";
import { branch, city, garage, garageService, holiday } from "@bms-carvolf/database/schema";
import { enabledModules, type ModuleOverride } from "@bms-carvolf/authorization/access";
import { effectiveProducts } from "@bms-carvolf/config/products";
import { ApiError } from "../../server/api/handler";
import { db } from "../../server/db";
import type { DbOrTx } from "../../server/db/types";
import { parseBranchDetails } from "../branches/schemas";
import { parseGarageProfile } from "../garage-profile/schemas";
import { lowestPrice } from "../services/car-size";
import { isOwnService } from "../services/scope";
import { categoriesOf, MAX_GARAGES, type SearchValues } from "./schemas";

/*
 * Which garages a customer can see and book, and what they see of them. Search, details, registering
 * and booking all go through findBookable, so a garage hidden from one is hidden from all of them:
 * status trial or active, Online Bookings switched on by the garage, the appointments module on for it
 * (a trial screen: plans don't switch it on), and at least one active branch. publicListing isn't
 * asked: it is on by default, so no garage chose it.
 *
 * Only what is listed here leaves: never the owner, staff, bank details, GSTIN or notes.
 */

export const GARAGE_GONE = "This garage no longer takes bookings.";

/** % and _ typed by a person are letters, not wildcards. */
const containing = (q: string) => `%${q.replace(/[\\%_]/g, "\\$&")}%`;

// tenant-scope: customers look across garages; only bookable ones pass, and only public fields are read
async function findBookable(conn: DbOrTx, where: SQL | undefined) {
  const rows = await conn
    .select({
      id: garage.id,
      name: garage.name,
      phone: garage.phone,
      profile: garage.profile,
      products: sql<string[]>`coalesce((select json_agg(gp.product_key) from garage_product gp where gp.garage_id = "garage"."id" and gp.enabled), '[]'::json)`,
      planModules: sql<string[]>`coalesce((select json_agg(pm.module_key) from garage_subscription gs inner join plan_module pm on pm.plan_id = gs.plan_id where gs.garage_id = "garage"."id" and gs.status in ('trialing', 'active', 'past_due')), '[]'::json)`,
      overrides: sql<ModuleOverride[]>`coalesce((select json_agg(json_build_object('moduleKey', o.module_key, 'enabled', o.enabled)) from garage_module_override o where o.garage_id = "garage"."id"), '[]'::json)`,
    })
    .from(garage)
    .where(and(inArray(garage.status, ["trial", "active"]), isNull(garage.deletedAt), sql`${garage.profile} #>> '{preferences,onlineBookings}' = 'true'`, where))
    .orderBy(asc(garage.name), asc(garage.id));
  const open = rows.flatMap((r) => {
    const profile = parseGarageProfile(r.profile);
    const modules = enabledModules(r.planModules, r.overrides, effectiveProducts(r.products, null));
    return profile.preferences.onlineBookings && modules.includes("appointments") ? [{ ...r, offered: profile.services, showPrices: profile.preferences.showPrices, hasServiceList: modules.includes("job_services") }] : [];
  });
  if (!open.length) return [];
  const branches = await conn
    .select({ id: branch.id, garageId: branch.garageId, name: branch.name, address: branch.addressLine1, area: branch.addressLine2, city: city.name, pincode: branch.pincode, phone: branch.phone, details: branch.details })
    .from(branch)
    .leftJoin(city, eq(city.id, branch.cityId))
    .where(and(inArray(branch.garageId, open.map((g) => g.id)), eq(branch.status, "active"), isNull(branch.deletedAt)))
    // The main branch first; when it is closed down, the first by name.
    .orderBy(desc(branch.isPrimary), asc(branch.name), asc(branch.id));
  return open.flatMap((g) => {
    const own = branches.filter((b) => b.garageId === g.id).map((b) => ({ ...b, phone: b.phone ?? g.phone, hours: parseBranchDetails(b.details).hours }));
    return own.length ? [{ ...g, branches: own }] : [];
  });
}
export type Bookable = Awaited<ReturnType<typeof findBookable>>[number];
export type BookableBranch = Bookable["branches"][number];

/** One garage, if customers may book it now. */
export async function bookableGarage(conn: DbOrTx, id: string): Promise<Bookable> {
  const [g] = await findBookable(conn, eq(garage.id, id));
  if (!g) throw new ApiError(404, "not_found", GARAGE_GONE);
  return g;
}

/**
 * The services a customer can pick at these garages: the garage's own list, when it uses one. Carries
 * the price whatever the garage chose, so answer with serviceView, never with these rows.
 */
export async function servicesFor(conn: DbOrTx, garages: readonly Bookable[]) {
  const ids = garages.filter((g) => g.hasServiceList).map((g) => g.id);
  if (!ids.length) return [];
  return conn
    .select({ id: garageService.id, garageId: garageService.garageId, branchId: garageService.branchId, name: garageService.name, minutes: garageService.minutes, price: garageService.price, sizePrices: garageService.sizePrices, priceIncludesTax: garageService.priceIncludesTax })
    .from(garageService)
    .where(and(inArray(garageService.garageId, ids), isNull(garageService.deletedAt), isOwnService, eq(garageService.isActive, true), eq(garageService.isVisibleToCustomers, true)))
    .orderBy(asc(garageService.name), asc(garageService.id));
}
export const servicesAt = <T extends { garageId: string; branchId: string | null }>(services: readonly T[], b: BookableBranch): T[] =>
  services.filter((s) => s.garageId === b.garageId && (s.branchId === null || s.branchId === b.id));

/** The one place that lets a price out: only when the garage chose to show its prices. */
function serviceView(g: Bookable, s: Awaited<ReturnType<typeof servicesFor>>[number]) {
  const { price, varies } = lowestPrice(s.price, s.sizePrices);
  return {
    id: s.id,
    name: s.name,
    minutes: s.minutes,
    pricePaise: g.showPrices ? price : null,
    /** Bigger cars cost more: show "From". False with a hidden price, which gives nothing away. */
    priceFrom: g.showPrices && varies,
    priceIncludesTax: g.showPrices ? s.priceIncludesTax : null,
  };
}

const place = (b: BookableBranch) => ({ area: b.area ?? "", city: b.city ?? "", pincode: b.pincode ?? "", address: b.address ?? "", phone: b.phone ?? "", hours: b.hours });

async function present(conn: DbOrTx, garages: readonly Bookable[]) {
  if (!garages.length) return [];
  const [services, holidays] = await Promise.all([
    servicesFor(conn, garages),
    conn
      .select({ garageId: holiday.garageId, day: holiday.day, name: holiday.name })
      .from(holiday)
      .where(and(inArray(holiday.garageId, garages.map((g) => g.id)), gte(holiday.day, sql`(now() at time zone 'Asia/Kolkata')::date`)))
      .orderBy(asc(holiday.day)),
  ]);
  return garages.map((g) => {
    const main = g.branches[0]!;
    return {
      id: g.id,
      name: g.name,
      ...place(main),
      holidays: holidays.filter((h) => h.garageId === g.id).map(({ day, name }) => ({ day, name })),
      categories: categoriesOf(g.offered),
      offers: g.offered.join(", "),
      // Everything offered at any branch listed below; each branch says which of them it does.
      services: services.filter((s) => g.branches.some((b) => servicesAt([s], b).length)).map((s) => serviceView(g, s)),
      showPrices: g.showPrices,
      branchId: main.id,
      branches: g.branches.map((b) => ({ id: b.id, name: b.name, ...place(b), serviceIds: servicesAt(services, b).map((s) => s.id) })),
    };
  });
}
export type GarageView = Awaited<ReturnType<typeof present>>[number];

/** Bookable garages by city, area, PIN code or name of any branch, and by type of work. At most MAX_GARAGES, by name. */
export async function searchGarages({ query, category }: SearchValues): Promise<GarageView[]> {
  const like = containing(query);
  const inBranch = db
    .select({ one: sql`1` })
    .from(branch)
    .leftJoin(city, eq(city.id, branch.cityId))
    .where(and(eq(branch.garageId, garage.id), eq(branch.status, "active"), isNull(branch.deletedAt), or(ilike(city.name, like), ilike(branch.addressLine2, like), ilike(branch.pincode, like))));
  const found = await findBookable(db, query ? or(ilike(garage.name, like), exists(inBranch)) : undefined);
  return present(db, found.filter((g) => !category || categoriesOf(g.offered).includes(category)).slice(0, MAX_GARAGES));
}

export async function garageDetails(id: string): Promise<GarageView> {
  return (await present(db, [await bookableGarage(db, id)]))[0]!;
}

/** Null when the garage has stopped taking bookings. */
export async function garageIfBookable(id: string): Promise<GarageView | null> {
  return (await present(db, await findBookable(db, eq(garage.id, id))))[0] ?? null;
}
