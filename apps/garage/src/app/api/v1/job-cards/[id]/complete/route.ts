import { markWorkComplete } from "@/features/job-sheets/actions";
import { jobCardStep } from "@/features/job-sheets/api-actions";

/** POST /api/v1/job-cards/{id}/complete */
export const POST = jobCardStep(markWorkComplete);
