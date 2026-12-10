import "server-only";
import { and, count, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "../../server/db";
import { notification } from "@bms-carvolf/database/schema";
import type { DbOrTx } from "../../server/db/types";
import { can, type Access } from "@bms-carvolf/authorization/access";
import { isSeverity, notificationHref, notificationModule, type Severity } from "./rules";

/*
 * The signed-in person's feed. Every read and write is scoped to (garage, user): callers pass
 * ctx.garage.id and ctx.user.id from the DAL, never ids from the client.
 */

export type FeedOwner = { garageId: string; userId: string };

export type FeedItem = {
  id: string;
  type: string;
  severity: Severity;
  title: string;
  body: string | null;
  /** null when the entity has no screen or the person can't open it. */
  href: string | null;
  read: boolean;
  createdAt: string;
};

export const FEED_SIZE = 30;

const mine = (o: FeedOwner) => and(eq(notification.garageId, o.garageId), eq(notification.userId, o.userId));

export async function unreadCount(o: FeedOwner, conn: DbOrTx = db): Promise<number> {
  const [row] = await conn.select({ n: count() }).from(notification).where(and(mine(o), isNull(notification.readAt)));
  return row?.n ?? 0;
}

/** Latest items, newest first. Links are dropped for modules the person can no longer view. */
export async function listFeed(o: FeedOwner, access: Access, conn: DbOrTx = db, size = FEED_SIZE): Promise<FeedItem[]> {
  const rows = await conn
    .select({
      id: notification.id,
      type: notification.type,
      severity: notification.severity,
      title: notification.title,
      body: notification.body,
      entityType: notification.entityType,
      entityId: notification.entityId,
      readAt: notification.readAt,
      createdAt: notification.createdAt,
    })
    .from(notification)
    .where(mine(o))
    .orderBy(desc(notification.createdAt), desc(notification.id))
    .limit(size);
  return rows.map((r) => {
    const mod = notificationModule(r);
    return {
      id: r.id,
      type: r.type,
      severity: isSeverity(r.severity) ? r.severity : "info",
      title: r.title,
      body: r.body,
      href: mod && can(access, mod) ? notificationHref(r) : null,
      read: r.readAt !== null,
      createdAt: r.createdAt.toISOString(),
    };
  });
}

/** Mark some of the person's items read. Ids that aren't theirs are ignored. */
export async function markRead(o: FeedOwner, ids: string[], conn: DbOrTx = db): Promise<number> {
  if (ids.length === 0) return 0;
  const rows = await conn
    .update(notification)
    .set({ readAt: sql`now()` })
    .where(and(mine(o), inArray(notification.id, ids), isNull(notification.readAt)))
    .returning({ id: notification.id });
  return rows.length;
}

export async function markAllRead(o: FeedOwner, conn: DbOrTx = db): Promise<number> {
  const rows = await conn
    .update(notification)
    .set({ readAt: sql`now()` })
    .where(and(mine(o), isNull(notification.readAt)))
    .returning({ id: notification.id });
  return rows.length;
}
