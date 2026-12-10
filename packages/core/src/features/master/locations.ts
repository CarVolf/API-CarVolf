import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { asc } from "drizzle-orm";
import { db } from "../../server/db";
import { city, state } from "@bms-carvolf/database/schema";

export type LocationOptions = {
  states: { id: string; name: string; code: string; gstCode: string }[];
  cities: { id: string; stateId: string; name: string }[];
};

/** Shared master data; cached across requests and invalidated by tag when the console edits it. */
export async function getLocationOptions(): Promise<LocationOptions> {
  "use cache";
  cacheLife("days");
  cacheTag("master:locations");
  const [states, cities] = await Promise.all([
    db.select({ id: state.id, name: state.name, code: state.code, gstCode: state.gstCode }).from(state).orderBy(asc(state.name)),
    db.select({ id: city.id, stateId: city.stateId, name: city.name }).from(city).orderBy(asc(city.name)),
  ]);
  return { states, cities };
}
