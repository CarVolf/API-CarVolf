import { apiRoute, ApiError, fromAction, readJson } from "@/server/api/handler";
import { assertCan } from "@/server/auth/session";
import { scanBody } from "@/features/delivery/api";
import { verifyScanAction } from "@/features/delivery/actions";

/**
 * POST /api/v1/gate-passes/verify-scan with { "token": "…" }: release the vehicle on the scanned QR.
 * 200 with { released: true, … } or { released: false, reason, message }, as the web's gate view.
 */
export const POST = apiRoute(async (request) => {
  await assertCan("delivery", "edit");
  const parsed = scanBody.safeParse(await readJson(request));
  if (!parsed.success) throw new ApiError(422, "validation_failed", "Scan the QR on the gate pass.", { token: ["Scan the QR on the gate pass."] });
  return fromAction(await verifyScanAction(parsed.data.token));
});
