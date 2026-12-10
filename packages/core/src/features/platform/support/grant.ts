/** How long one Open Garage grant lasts (G2, docs/security/rbac-permission-matrix.md). */
export const SUPPORT_GRANT_MINUTES = 60;

/** How long a garage's support code stays usable after a Garage Admin issues it. */
export const SUPPORT_CODE_MINUTES = 15;

/** Wrong codes allowed before a support code stops working; the garage then issues a new one. */
export const SUPPORT_CODE_MAX_ATTEMPTS = 5;
