import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { documentSequence } from "./schema";
import type { Tx } from "./types";
import { formatDocumentNumber, sequencePeriod, type SequenceKind } from "@/lib/numbering";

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

/** Allocate and format the next document number, e.g. CVG001_0143 or INV/2026-27/0419. */
export async function allocateNumber(
  tx: Tx,
  opts: { garageId: string; garageCode: string; kind: SequenceKind; date?: Date },
): Promise<string> {
  const period = sequencePeriod(opts.kind, opts.date ?? new Date());
  const n = await nextSequenceValue(tx, opts.garageId, opts.kind, period);
  return formatDocumentNumber(opts.kind, n, { garageCode: opts.garageCode, period });
}
