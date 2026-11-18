/**
 * Document number formats (docs/architecture/data-model.md §5). Pure; allocation of the
 * counter itself happens in src/server/db/sequence.ts inside the business transaction.
 */

export type SequenceKind =
  | "job"
  | "inspection"
  | "estimate"
  | "work_order"
  | "invoice"
  | "payment_memo"
  | "receipt"
  | "gate_pass"
  | "purchase_order"
  | "customer"
  | "employee";

/** Indian financial year (April–March) for a date, e.g. 13 Nov 2026 → "2026-27". */
export function financialYear(date: Date): string {
  const y = date.getFullYear();
  const start = date.getMonth() >= 3 ? y : y - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
}

/** Which counter period a document uses. Lifetime series use "". */
export function sequencePeriod(kind: SequenceKind, date: Date): string {
  switch (kind) {
    case "invoice":
    case "payment_memo":
    case "receipt":
      return financialYear(date);
    case "work_order":
    case "gate_pass":
      return String(date.getFullYear());
    default:
      return "";
  }
}

const pad = (n: number, width = 4) => String(n).padStart(width, "0");

export function formatDocumentNumber(kind: SequenceKind, n: number, opts: { garageCode: string; period: string }): string {
  switch (kind) {
    case "job":
      return `${opts.garageCode}_${pad(n)}`;
    case "invoice":
      return `INV/${opts.period}/${pad(n)}`;
    case "payment_memo":
      return `PM/${opts.period}/${pad(n)}`;
    case "receipt":
      return `RCT/${opts.period}/${pad(n)}`;
    case "work_order":
      return `WO-${opts.period}-${pad(n)}`;
    case "gate_pass":
      return `GP-${opts.period}-${pad(n)}`;
    case "estimate":
      return `EST-${pad(n)}`;
    case "inspection":
      return `INS-${pad(n)}`;
    case "purchase_order":
      return `PO-${pad(n)}`;
    case "customer":
      return `CU-${pad(n)}`;
    case "employee":
      return `EMP-${pad(n)}`;
  }
}

/** Garage code rule: 3–16 of A–Z, 0–9 and "-". Default is CVG + zero-padded garage number. */
export const GARAGE_CODE_PATTERN = /^[A-Z0-9-]{3,16}$/;

export function defaultGarageCode(garageNumber: number): string {
  return `CVG${pad(garageNumber, 3)}`;
}

/** "rj-14 cb 7781" → "RJ14CB7781" (lookup/uniqueness key). */
export function registrationKey(registration: string): string {
  return registration.toUpperCase().replace(/[^A-Z0-9]/g, "");
}
