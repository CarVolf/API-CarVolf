import "server-only";
import { apiRoute, fromAction } from "../../server/api/handler";
import { assertCan } from "../../server/auth/session";
import type { ActionResult } from "../../lib/action";
import { idFromPath } from "./api";

/**
 * POST /api/v1/job-cards/{id}/<step>: one workflow step, through the web's own server action.
 * The edit right is checked first so a refusal is a 403, not the action's "can't do that" 409.
 */
export function jobCardStep(step: (id: string) => Promise<ActionResult<unknown>>) {
  return apiRoute<{ id: string }>(async (_request, _session, route) => {
    await assertCan("job_sheets", "edit");
    return fromAction(await step(idFromPath((await route.params).id)));
  });
}
