import { formatDocumentNumber, sequencePeriod, type SequenceKind } from "@/lib/numbering";

/* Pure helpers for the read-only Numbering tab. */

export const NUMBERING_SERIES: { kind: SequenceKind; label: string }[] = [
  { kind: "job", label: "Job ID" },
  { kind: "inspection", label: "Inspection" },
  { kind: "estimate", label: "Estimate" },
  { kind: "work_order", label: "Work Order" },
  { kind: "invoice", label: "Tax Invoice" },
  { kind: "payment_memo", label: "Payment Memo" },
  { kind: "receipt", label: "Receipt" },
  { kind: "gate_pass", label: "Gate Pass" },
  { kind: "purchase_order", label: "Purchase Order" },
  { kind: "customer", label: "Customer Code" },
  { kind: "employee", label: "Employee Code" },
];

export type NumberingRow = { kind: SequenceKind; label: string; period: string; next: number; nextNumber: string; example: string };

/** Pure: next numbers for each series from the stored counters. */
export function numberingRows(garageCode: string, counters: { kind: string; period: string; nextValue: number }[], now = new Date()): NumberingRow[] {
  return NUMBERING_SERIES.map(({ kind, label }) => {
    const period = sequencePeriod(kind, now);
    const next = counters.find((c) => c.kind === kind && c.period === period)?.nextValue ?? 1;
    return {
      kind,
      label,
      period,
      next,
      nextNumber: formatDocumentNumber(kind, next, { garageCode, period }),
      example: formatDocumentNumber(kind, 1, { garageCode, period }),
    };
  });
}
