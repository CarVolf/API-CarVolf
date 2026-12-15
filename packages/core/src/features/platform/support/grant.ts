/** How long one Open Garage grant lasts (G2, docs/security/rbac-permission-matrix.md). */
export const SUPPORT_GRANT_MINUTES = 60;

/** How long a garage's support code stays usable after a Garage Admin issues it. */
export const SUPPORT_CODE_MINUTES = 15;

/**
 * Why a Super Admin opens a garage, picked from a list in the Open Garage dialog. The label is
 * saved as the reason, with any details after it; "other" saves the details alone, so they're required.
 */
export const SUPPORT_REASONS = [
  { value: "data_fix", label: "Fix data the garage reported" },
  { value: "bug", label: "Investigate a bug or error" },
  { value: "setup", label: "Help with setup or settings" },
  { value: "training", label: "Guide the garage team" },
  { value: "billing", label: "Billing or subscription" },
  { value: "other", label: "Other" },
] as const;

/** The reason saved with a support grant: the picked label, then any details. */
export function supportReasonText(value: string, details: string): string {
  const extra = details.trim();
  if (value === "other") return extra;
  const label = SUPPORT_REASONS.find((r) => r.value === value)?.label;
  if (!label) return "";
  return extra ? `${label}: ${extra}` : label;
}

/** Wrong codes allowed before a support code stops working; the garage then issues a new one. */
export const SUPPORT_CODE_MAX_ATTEMPTS = 5;
