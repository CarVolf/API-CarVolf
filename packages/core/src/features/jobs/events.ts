import "server-only";
import { jobEvent } from "@bms-carvolf/database/schema";
import type { Tx } from "../../server/db/types";
import type { GarageContext } from "../../server/auth/session";

type Actor = Pick<GarageContext, "user" | "garage">;

/** Append to the visit timeline (job_event). Standalone so any service can import it without cycles. */
export async function addJobEvent(tx: Tx, ctx: Actor, jobId: string, type: string, message: string, data?: Record<string, unknown>) {
  await tx.insert(jobEvent).values({ garageId: ctx.garage.id, jobId, type, message, data: data ?? null, actorId: ctx.user.id });
}
