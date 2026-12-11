import { apiRoute, fromAction, readJson } from "@/server/api/handler";
import { assertCan } from "@/server/auth/session";
import { idFromPath } from "@/features/job-sheets/api";
import { addRequestToSheet } from "@/features/job-sheets/actions";

/**
 * POST /api/v1/job-cards/{id}/requests with { "text": "AC not cooling" }: a Requested Service task,
 * through the web's addRequestToSheet (also added to the visit's Work Requested). Open job cards only.
 */
export const POST = apiRoute<{ id: string }>(async (request, _session, route) => {
  // The edit right first, so a refusal is a 403 even for a body the action would reject.
  await assertCan("job_sheets", "edit");
  const id = idFromPath((await route.params).id);
  const body = await readJson(request);
  return fromAction(await addRequestToSheet(id, { text: typeof body.text === "string" ? body.text : "" }));
});
