import { startWork } from "@/features/job-sheets/actions";
import { jobCardStep } from "@/features/job-sheets/api-actions";

/** POST /api/v1/job-cards/{id}/start */
export const POST = jobCardStep(startWork);
