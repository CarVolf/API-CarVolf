import "server-only";
import type { GarageContext } from "../../server/auth/session";
import { loadBusinessAlerts, type BusinessAlert } from "./alerts";
import { listFeed, unreadCount, type FeedItem } from "./queries";

/*
 * Bell reads, served by GET route handlers under /api/notifications. Reads go through GET
 * rather than server actions because Next runs a page's server actions one at a time: a
 * background count must never queue behind (or delay) someone's save.
 */

export type BellSummary = { unread: number };
export type BellFeed = { unread: number; items: FeedItem[]; alerts: BusinessAlert[] };

export async function bellSummary(ctx: GarageContext): Promise<BellSummary> {
  return { unread: await unreadCount({ garageId: ctx.garage.id, userId: ctx.user.id }) };
}

export async function bellFeed(ctx: GarageContext): Promise<BellFeed> {
  const owner = { garageId: ctx.garage.id, userId: ctx.user.id };
  const [unread, items, alerts] = await Promise.all([
    unreadCount(owner),
    listFeed(owner, ctx.access),
    loadBusinessAlerts({ garageId: ctx.garage.id, branchId: ctx.branch.id, access: ctx.access }),
  ]);
  return { unread, items, alerts };
}
