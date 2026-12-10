import "server-only";
import { and, asc, count, desc, eq, ilike, or, sql } from "drizzle-orm";
import { db } from "../../../server/db";
import { city, state } from "@bms-carvolf/database/schema";
import { requirePlatform } from "../../../server/auth/session";
import { offsetOf, type ListParams } from "../../../lib/list-params";
import { likePattern, uuidOrUndefined } from "./server";

export const STATE_SORT = ["name", "code", "gstCode", "cities"] as const;
export const CITY_SORT = ["name", "state", "used"] as const;

// Outer columns fully qualified (see vehicle-queries.ts).
const citiesInState = sql<number>`(select count(*)::int from city c where c.state_id = "state"."id")`;
// Branches, customers and invoices (place of supply) that point at the state or one of its cities.
const stateUsage = sql<number>`((select count(*) from branch b where b.state_id = "state"."id" or b.city_id in (select c.id from city c where c.state_id = "state"."id"))
  + (select count(*) from customer cu where cu.state_id = "state"."id" or cu.city_id in (select c.id from city c where c.state_id = "state"."id"))
  + (select count(*) from invoice i where i.place_of_supply_state_id = "state"."id"))::int`;
const cityUsage = sql<number>`((select count(*) from branch b where b.city_id = "city"."id")
  + (select count(*) from customer cu where cu.city_id = "city"."id"))::int`;

export type StateRow = { id: string; name: string; code: string; gstCode: string; isUnionTerritory: boolean; cities: number; used: number };

export async function listStates(params: ListParams, filters: { kind?: string } = {}): Promise<{ rows: StateRow[]; total: number }> {
  await requirePlatform("locations");
  const q = params.q?.trim();
  const where = and(
    q ? or(ilike(state.name, likePattern(q)), ilike(state.code, likePattern(q)), ilike(state.gstCode, likePattern(q))) : undefined,
    filters.kind === "state" ? eq(state.isUnionTerritory, false) : filters.kind === "ut" ? eq(state.isUnionTerritory, true) : undefined,
  );
  const sortCol = { name: state.name, code: state.code, gstCode: state.gstCode, cities: citiesInState }[params.sort?.field ?? "name"] ?? state.name;
  const order = params.sort?.dir === "desc" ? desc(sortCol) : asc(sortCol);
  const [rows, [totalRow]] = await Promise.all([
    db
      .select({ id: state.id, name: state.name, code: state.code, gstCode: state.gstCode, isUnionTerritory: state.isUnionTerritory, cities: citiesInState, used: stateUsage })
      .from(state)
      .where(where)
      .orderBy(order, asc(state.name))
      .limit(params.size)
      .offset(offsetOf(params)),
    db.select({ n: count() }).from(state).where(where),
  ]);
  return { rows, total: totalRow!.n };
}

export type CityRow = { id: string; stateId: string; stateName: string; name: string; used: number };

export async function listCities(params: ListParams, filters: { stateId?: string } = {}): Promise<{ rows: CityRow[]; total: number }> {
  await requirePlatform("locations");
  const q = params.q?.trim();
  const stateId = uuidOrUndefined(filters.stateId);
  const where = and(q ? ilike(city.name, likePattern(q)) : undefined, stateId ? eq(city.stateId, stateId) : undefined);
  const sortCol = { name: city.name, state: state.name, used: cityUsage }[params.sort?.field ?? "state"] ?? state.name;
  const order = params.sort?.dir === "desc" ? desc(sortCol) : asc(sortCol);
  const [rows, [totalRow]] = await Promise.all([
    db
      .select({ id: city.id, stateId: city.stateId, stateName: state.name, name: city.name, used: cityUsage })
      .from(city)
      .innerJoin(state, eq(state.id, city.stateId))
      .where(where)
      .orderBy(order, asc(state.name), asc(city.name))
      .limit(params.size)
      .offset(offsetOf(params)),
    db.select({ n: count() }).from(city).where(where),
  ]);
  return { rows, total: totalRow!.n };
}

export type LocationStats = { states: number; territories: number; cities: number };

export async function locationStats(): Promise<LocationStats> {
  await requirePlatform("locations");
  const [[s], [c]] = await Promise.all([
    db.select({ total: count(), uts: sql<number>`(count(*) filter (where ${state.isUnionTerritory}))::int` }).from(state),
    db.select({ n: count() }).from(city),
  ]);
  return { states: s!.total - s!.uts, territories: s!.uts, cities: c!.n };
}

export async function statePicker(): Promise<{ id: string; name: string }[]> {
  await requirePlatform("locations");
  return db.select({ id: state.id, name: state.name }).from(state).orderBy(asc(state.name));
}
