import "server-only";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "../../../server/db";
import { platformPayment } from "@bms-carvolf/database/schema";
import type { PlanPaymentDetails, PlatformPaymentStatus } from "./schemas";

/*
 * Only what Pending Approvals reads. BMS-CarVolf's file of the same name also serves the payment page
 * and the console's Payments page, which this API doesn't have.
 */

export type PlanPayment = { status: PlatformPaymentStatus; amount: number; reference: string | null; code: string; token: string } & PlanPaymentDetails;

/** Payments made against plan requests, newest first: the garage's Plan Details, and Pending Approvals. */
export async function paymentsForPlanRequests(garageIds: string[], requestIds: string[]): Promise<PlanPayment[]> {
  if (!garageIds.length || !requestIds.length) return [];
  const rows = await db
    .select()
    .from(platformPayment)
    .where(
      and(
        inArray(platformPayment.garageId, garageIds),
        eq(platformPayment.purpose, "plan"),
        inArray(sql`${platformPayment.details}->>'requestId'`, requestIds),
        inArray(platformPayment.status, ["awaiting", "submitted", "confirmed", "rejected"]),
      ),
    )
    .orderBy(desc(platformPayment.createdAt));
  return rows.map((r) => ({ status: r.status, amount: r.amount, reference: r.reference, code: r.code, token: r.token, ...(r.details as PlanPaymentDetails) }));
}
