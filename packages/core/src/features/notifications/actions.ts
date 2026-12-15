"use server";

import { z } from "zod";
import { requireGarage } from "../../server/auth/session";
import type { ActionResult } from "../../lib/action";
import { markAllRead, markRead, unreadCount } from "./queries";

/*
 * Header bell. Notifications belong to the signed-in person: every call resolves the garage
 * and user from the session (requireGarage) and never trusts an owner from the client.
 * Business alerts are computed per call for the active branch and the person's access.
 */

import type { BellSummary } from "./bell";

const idSchema = z.uuid();

export async function markNotificationReadAction(id: string): Promise<ActionResult<BellSummary>> {
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) return { ok: false, message: "That notification no longer exists." };
  const ctx = await requireGarage();
  const owner = { garageId: ctx.garage.id, userId: ctx.user.id };
  await markRead(owner, [parsed.data]);
  return { ok: true, data: { unread: await unreadCount(owner) } };
}

export async function markAllNotificationsReadAction(): Promise<ActionResult<BellSummary>> {
  const ctx = await requireGarage();
  const owner = { garageId: ctx.garage.id, userId: ctx.user.id };
  await markAllRead(owner);
  return { ok: true, data: { unread: 0 } };
}
