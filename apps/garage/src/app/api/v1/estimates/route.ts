import { apiRoute, fromAction, readJson } from "@/server/api/handler";
import { saveEstimate } from "@/features/estimates/actions";
import type { EstimateInput } from "@/features/estimates/schemas";

/** POST /api/v1/estimates saves a draft estimate for an existing job, optionally sending it. */
export const POST = apiRoute(async (request) => {
  const body = await readJson(request);
  if (typeof body.jobId !== "string" || !body.input || typeof body.input !== "object" || Array.isArray(body.input)) {
    return fromAction({ ok: false, message: "Send a jobId and estimate input." });
  }
  return fromAction(await saveEstimate({ jobId: body.jobId }, body.input as EstimateInput), 201);
});
