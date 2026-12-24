import { consoleRoute } from "@bms-carvolf/core/server/api/console-handler";
import { forgetFingerprint } from "@bms-carvolf/core/server/api/console-auth";
import { ApiError, ok, readJson } from "@bms-carvolf/core/server/api/handler";
import { keySchema } from "../schema";

/** POST /api/console/v1/auth/fingerprint/forget: { publicKey }. Turns off fingerprint sign-in on this phone; the session stays. */
export const POST = consoleRoute({ area: null }, async (request, ctx) => {
  const parsed = keySchema.safeParse(await readJson(request));
  if (!parsed.success) throw new ApiError(422, "validation_failed", "This phone's fingerprint key can't be used.");
  await forgetFingerprint(ctx.user.id, parsed.data.publicKey);
  return ok(null, { message: "Fingerprint sign-in is off on this phone." });
});
