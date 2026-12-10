import { z } from "zod";
import { fieldErrorsFrom } from "@bms-carvolf/core/lib/action";
import { publicConsoleRoute } from "@bms-carvolf/core/server/api/console-handler";
import { passwordStep } from "@bms-carvolf/core/server/api/console-auth";
import { ApiError, ok, rateLimited, readJson } from "@bms-carvolf/core/server/api/handler";
import { limitByIp, RATE_LIMITS } from "@bms-carvolf/core/server/rate-limit";

const schema = z.object({
  email: z.email("Enter your email address.").trim().toLowerCase().max(254),
  password: z.string().min(1, "Enter your password.").max(200),
});

/**
 * POST /api/console/v1/auth/sign-in: { email, password } → { twoFactorRequired, challenge,
 * challengeExpiresAt, methods }. No session yet: the app sends the challenge with a code to
 * /auth/two-factor/totp or /auth/two-factor/backup-code. Better Auth's per-IP limit covers HTTP
 * requests only, so this route sets its own; the per-account limit runs in auth.ts.
 */
export const POST = publicConsoleRoute(async (request) => {
  const limited = await limitByIp("console-sign-in", RATE_LIMITS.consoleSignInIp);
  if (!limited.allowed) return rateLimited(limited, "Too many sign-in attempts. Wait a minute and try again.");
  const parsed = schema.safeParse(await readJson(request));
  if (!parsed.success) throw new ApiError(422, "validation_failed", "Check the highlighted fields.", fieldErrorsFrom(parsed.error));
  const step = await passwordStep(parsed.data.email, parsed.data.password);
  return ok({ twoFactorRequired: true, ...step, methods: ["totp", "backup_code"] });
});
