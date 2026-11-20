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

/**
 * Which counter period a document uses. Every series is now one running count per garage
 * (""), so numbers never repeat; older documents keep the numbers they were issued with.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- kept so a dated series can come back without touching callers
export function sequencePeriod(_kind: SequenceKind, _date: Date): string {
  return "";
}

const pad = (n: number, width = 4) => String(n).padStart(width, "0");

/**
 * Every number starts with the garage code: CVG001_0001. Tax invoices and receipts use a
 * hyphen (CVG001-0001) and payment memos a slash (CVG001/0001): GST allows only letters,
 * digits, "-" and "/" on an invoice, and memos share the invoice table, so they need their own
 * shape to stay unique.
 */
export function formatDocumentNumber(kind: SequenceKind, n: number, opts: { garageCode: string; period?: string }): string {
  switch (kind) {
    case "invoice":
    case "receipt":
      return `${opts.garageCode}-${pad(n)}`;
    case "payment_memo":
      return `${opts.garageCode}/${pad(n)}`;
    default:
      return `${opts.garageCode}_${pad(n)}`;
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
