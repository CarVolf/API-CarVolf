import "server-only";
import { and, eq } from "drizzle-orm";
import { platformAdmin, user } from "@bms-carvolf/database/schema";
import type { DbOrTx } from "../../../server/db/types";
import { logActivity } from "../../../server/audit";

/**
 * An invited console admin becomes active when they set their password from the one-time
 * link (the link proves they own the email). Call after the link is consumed; a no-op for
 * anyone without a pending console invite. Returns true when access was activated.
 */
export async function activatePlatformInvite(tx: DbOrTx, userId: string): Promise<boolean> {
  const [row] = await tx
    .update(platformAdmin)
    .set({ status: "active" })
    .where(and(eq(platformAdmin.userId, userId), eq(platformAdmin.status, "invited")))
    .returning({ id: platformAdmin.id });
  if (!row) return false;
  const [u] = await tx.select({ id: user.id, name: user.name, email: user.email }).from(user).where(eq(user.id, userId));
  if (u) {
    await logActivity(tx, { user: u, garage: null, staff: null }, { action: "status_change", entityType: "platform_admin", entityId: row.id, summary: `${u.name} accepted the console invite`, before: { status: "invited" }, after: { status: "active" } });
  }
  return true;
}
