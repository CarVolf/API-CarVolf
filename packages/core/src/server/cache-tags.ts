import "server-only";
import { revalidateTag, updateTag } from "next/cache";

/*
 * Cache tags for garage reference data (docs/architecture/garage-backup-and-caching.md → Part 1).
 * Every tag carries the garage id, so one garage's writes never clear or reach another garage's
 * entries. Every cached entry also carries the umbrella tag `garage:<id>`, which a restore or a
 * platform erase clears in one call.
 *
 * Server actions call `updateGarageTags` (read-your-own-writes). Route handlers and crons can't call
 * updateTag, so they call `expireGarageTags`.
 */

export type GarageCacheArea = "settings" | "tax" | "services" | "bays" | "roles" | "part-catalog" | "plan";

export const garageTag = (garageId: string) => `garage:${garageId}`;
export const garageAreaTag = (garageId: string, area: GarageCacheArea) => `garage:${garageId}:${area}`;

/*
 * Cache lifetimes, in seconds. Kept well under the "hours" profile on purpose: the console is a
 * separate deployment of this code, so its writes (support mode, platform masters, plans) clear
 * only the console's own cache. A garage-app entry the console changed stays stale until it
 * revalidates. Garage writes clear their tags straight away, so these only bound console staleness.
 * `stale` matches the session's client stale time (src/server/auth/session.ts).
 */
/** Data the garage itself edits (settings, tax rates, bays, roles). */
export const GARAGE_CACHE_LIFE = { stale: 60, revalidate: 600, expire: 3600 };
/** Data only the console edits (service catalogue, own part lists): at most a few minutes stale. */
export const CONSOLE_CACHE_LIFE = { stale: 60, revalidate: 60, expire: 300 };

/** Both tags for a cached reader: `cacheTag(...garageCacheTags(id, "tax"))`. */
export function garageCacheTags(garageId: string, area: GarageCacheArea): [string, string] {
  return [garageAreaTag(garageId, area), garageTag(garageId)];
}

/** From a server action, after the transaction commits. No areas = everything for the garage. */
export function updateGarageTags(garageId: string, ...areas: GarageCacheArea[]) {
  if (areas.length === 0) updateTag(garageTag(garageId));
  for (const area of areas) updateTag(garageAreaTag(garageId, area));
}

/** From a route handler or cron, after the transaction commits. No areas = everything for the garage. */
export function expireGarageTags(garageId: string, ...areas: GarageCacheArea[]) {
  if (areas.length === 0) revalidateTag(garageTag(garageId), { expire: 0 });
  for (const area of areas) revalidateTag(garageAreaTag(garageId, area), { expire: 0 });
}
