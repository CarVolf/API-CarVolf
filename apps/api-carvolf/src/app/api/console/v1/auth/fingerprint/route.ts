import { consoleRoute } from "@bms-carvolf/core/server/api/console-handler";
import { enrolFingerprint } from "@bms-carvolf/core/server/api/console-auth";
import { ApiError, ok, readJson } from "@bms-carvolf/core/server/api/handler";
import { keySchema } from "./schema";

/** POST /api/console/v1/auth/fingerprint: { publicKey } → { trustedUntil }. Turns on fingerprint sign-in for the signed-in admin on this phone. */
export const POST = consoleRoute({ area: null }, async (request, ctx) => {
  const parsed = keySchema.safeParse(await readJson(request));
  if (!parsed.success) throw new ApiError(422, "validation_failed", "This phone's fingerprint key can't be used.");
  return ok(await enrolFingerprint(ctx.user.id, parsed.data.publicKey));
});
