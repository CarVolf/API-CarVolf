import "server-only";
import { sql } from "drizzle-orm";
import type { Tx } from "./types";

/**
 * A job card carries its visit's Job ID as its number (one visit, one number), e.g.
 * CVG001_0045; a second job card for the same visit gets /2, /3…. Every other document
 * has its own running series (see numbering.ts).
 */
export type VisitDocument = "work_order";

export async function visitNumber(tx: Tx, table: VisitDocument, garageId: string, jobNumber: string): Promise<string> {
  // tenant-scope: filtered by garage_id; table name comes from the fixed union above.
  const res = await tx.execute(
    sql`select distinct number from ${sql.raw(`"${table}"`)} where garage_id = ${garageId} and (number = ${jobNumber} or number like ${`${jobNumber}/%`})`,
  );
  const taken = new Set((res.rows as { number: string }[]).map((r) => r.number));
  if (!taken.has(jobNumber)) return jobNumber;
  for (let i = 2; ; i++) {
    const n = `${jobNumber}/${i}`;
    if (!taken.has(n)) return n;
  }
}
