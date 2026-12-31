import "server-only";
import { eq } from "drizzle-orm";
import { customerAccount } from "@bms-carvolf/database/schema";
import { ApiError } from "../../server/api/handler";
import type { Tx } from "../../server/db/types";

/**
 * Every change a customer makes takes this lock first, so two of their requests can't both pass a limit
 * or book a vehicle while it is being removed. Then the registration, then appointments or counters.
 */
export async function lockAccount(tx: Tx, id: string): Promise<void> {
  const [row] = await tx.select({ id: customerAccount.id }).from(customerAccount).where(eq(customerAccount.id, id)).for("update");
  if (!row) throw new ApiError(401, "unauthenticated", "Sign in again.");
}
