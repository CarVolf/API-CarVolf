import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { documentSequence, garageSetting } from "@bms-carvolf/database/schema";
import type { DbOrTx, Tx } from "./types";
import { formatDocumentNumber, parsePrefixes, sequencePeriod, type SequenceKind } from "../../lib/numbering";

/**
 * Gap-free counter. Must run inside the business transaction: the UPDATE row lock
 * serialises concurrent issuers, and a rollback gives the number back.
 */
export async function nextSequenceValue(tx: Tx, garageId: string, kind: SequenceKind, period: string): Promise<number> {
  await tx.insert(documentSequence).values({ garageId, kind, period }).onConflictDoNothing();
  const [row] = await tx
    .update(documentSequence)
    .set({ nextValue: sql`${documentSequence.nextValue} + 1` })
    .where(and(eq(documentSequence.garageId, garageId), eq(documentSequence.kind, kind), eq(documentSequence.period, period)))
    .returning({ value: sql<number>`${documentSequence.nextValue} - 1` });
  if (!row) throw new Error(`Sequence ${kind}/${period} missing for garage ${garageId}`);
  return Number(row.value);
}

/** The garage's number prefixes (Settings → Numbering, Super Admin), over the defaults. */
export async function numberPrefixes(tx: DbOrTx, garageId: string) {
  const [row] = await tx
    .select({ value: garageSetting.value })
    .from(garageSetting)
    .where(and(eq(garageSetting.garageId, garageId), eq(garageSetting.key, "numbering")));
  return parsePrefixes(row?.value);
}

/** Allocate and format the next document number, e.g. INV-0419, JC-0062 or the Job ID CVG001_0143. */
export async function allocateNumber(
  tx: Tx,
  opts: { garageId: string; garageCode: string; kind: SequenceKind; date?: Date },
): Promise<string> {
  const period = sequencePeriod(opts.kind, opts.date ?? new Date());
  const n = await nextSequenceValue(tx, opts.garageId, opts.kind, period);
  const prefixes = opts.kind === "job" ? undefined : await numberPrefixes(tx, opts.garageId);
  return formatDocumentNumber(opts.kind, n, { garageCode: opts.garageCode, prefixes });
}
