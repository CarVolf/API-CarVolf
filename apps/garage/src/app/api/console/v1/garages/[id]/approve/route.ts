import { z } from "zod";
import { consoleRoute } from "@/server/api/console-handler";
import { ApiError, fromAction } from "@/server/api/handler";
import { approveGarage } from "@/features/platform/garages/actions";

/**
 * POST /api/console/v1/garages/{id}/approve: a garage waiting for approval goes to trial or active (matching its
 * subscription) and its admins are emailed, through the web's own action.
 */
export const POST = consoleRoute<{ id: string }>({ area: "garages" }, async (_request, _ctx, route) => {
  const { id } = await route.params;
  if (!z.uuid().safeParse(id).success) throw new ApiError(404, "not_found", "That garage doesn't exist.");
  return fromAction(await approveGarage(id));
});
