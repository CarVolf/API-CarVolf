import { markWorkComplete } from "@bms-carvolf/core/features/job-sheets/actions";
import { jobCardStep } from "@bms-carvolf/core/features/job-sheets/api-actions";

/**
 * POST /api/v1/job-cards/{id}/complete. Parts leave stock here, batches with the earliest expiry first.
 * 409 when only expired stock of a part is left; the message names the part, and nothing is saved.
 */
export const POST = jobCardStep(markWorkComplete);
