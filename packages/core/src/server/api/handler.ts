import "server-only";
import * as Sentry from "@sentry/nextjs";
import { mobileApiEnabled } from "../../env";
import type { ActionResult } from "../../lib/action";
import { currentSurface, surfaceRoute } from "../surface";
import { isBearerRequest } from "../auth/bearer";
import { ForbiddenError, getContext, type AppContext } from "../auth/session";
import { log } from "../observability/logger";
import { limitByUser, RATE_LIMITS, type LimitResult } from "../rate-limit";

/*
 * The mobile app's API (/api/v1, docs/architecture/mobile-api-v1.md). Every route.ts under
 * src/app/api/v1 exports handlers made by apiRoute or publicApiRoute, so each request gets the
 * same checks: the API is switched on, this is the garage app, the caller uses a bearer token (never
 * a cookie), the account is usable, and the per-person rate limit. Permissions stay where they are:
 * handlers call the existing server actions and queries, which call assertCan.
 */

export type ApiErrorCode =
  | "invalid_request"
  | "invalid_credentials"
  | "unauthenticated"
  | "forbidden"
  | "password_change_required"
  | "mfa_setup_required"
  | "two_factor_required"
  | "not_found"
  | "rejected"
  | "validation_failed"
  | "rate_limited"
  | "internal"
  // The console app's two-step sign-in (docs/architecture/console-mobile-api.md, section 3).
  | "invalid_code"
  | "challenge_expired"
  | "fingerprint_refused"
  | "recent_sign_in_required"
  | "mfa_locked"
  // The customer app (docs/architecture/customer-api-v1.md).
  | "details_required"
  | "email_unavailable"
  | "google_unavailable"
  | "invalid_google_token"
  | "idempotency_key_reused"
  | "request_in_progress";

/** Thrown inside a handler to answer with a specific status and code. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ApiErrorCode,
    message: string,
    readonly fieldErrors?: Record<string, string[]>,
    readonly headers?: Record<string, string>,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

const NO_STORE = { "cache-control": "private, no-store" } as const;

export function ok<T>(data: T, init: { status?: number; message?: string } = {}): Response {
  return Response.json(init.message ? { data, message: init.message } : { data }, { status: init.status ?? 200, headers: NO_STORE });
}

export function apiError(status: number, code: ApiErrorCode, message: string, fieldErrors?: Record<string, string[]>, headers: Record<string, string> = {}): Response {
  return Response.json({ error: { code, message, ...(fieldErrors ? { fieldErrors } : {}) } }, { status, headers: { ...NO_STORE, ...headers } });
}

/** A server action's result as an HTTP response (section 4 of the design). */
export function fromAction<T>(result: ActionResult<T>, successStatus = 200): Response {
  if (result.ok) return ok(result.data ?? null, { status: successStatus, message: result.message });
  if (result.fieldErrors) return apiError(422, "validation_failed", result.message, result.fieldErrors);
  return apiError(409, "rejected", result.message);
}

export function rateLimited(result: Extract<LimitResult, { allowed: false }>, message: string): Response {
  return apiError(429, "rate_limited", message, undefined, { "retry-after": String(result.retryAfter) });
}

/** Reads a JSON object body; anything else is a 400. */
export async function readJson(request: Request): Promise<Record<string, unknown>> {
  const body: unknown = await request.json().catch(() => undefined);
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new ApiError(400, "invalid_request", "Send a JSON object.");
  return body as Record<string, unknown>;
}

type Params = Record<string, string | string[]>;
export type RouteContext<P extends Params = Params> = { params: Promise<P> };
type RouteHandler<P extends Params> = (request: Request, route: RouteContext<P>) => Promise<Response>;

/** For the sign-in route only: no session yet, so no token check. */
export function publicApiRoute<P extends Params = Params>(handler: RouteHandler<P>): RouteHandler<P> {
  return surfaceRoute((request: Request, route: RouteContext<P>) => respond(request, null, () => handler(request, route)));
}

/** Every other route: a signed-in, usable account behind a bearer token. */
export function apiRoute<P extends Params = Params>(handler: (request: Request, ctx: AppContext, route: RouteContext<P>) => Promise<Response>): RouteHandler<P> {
  return surfaceRoute((request: Request, route: RouteContext<P>) =>
    respond(request, "user", async () => {
      // Cookies are never accepted here, so a browser can't be made to call the API (no CSRF).
      if (!isBearerRequest(request.headers)) throw new ApiError(401, "unauthenticated", "Sign in again.");
      const ctx = await getContext();
      if (!ctx) throw new ApiError(401, "unauthenticated", "Sign in again.");
      if (ctx.mustChangePassword) throw new ApiError(403, "password_change_required", "Change your temporary password on the web, then sign in again.");
      if (ctx.mustSetUpMfa) throw new ApiError(403, "mfa_setup_required", "Set up two-step sign-in on the web, then sign in again.");
      const limited = await limitByUser("mobile-api", ctx.user.id, RATE_LIMITS.mobileApiUser);
      if (!limited.allowed) return rateLimited(limited, "Too many requests. Wait a minute and try again.");
      return handler(request, ctx, route);
    }));
}

async function respond(request: Request, kind: "user" | null, run: () => Promise<Response>): Promise<Response> {
  const started = Date.now();
  // Off (the default) or on the console deployment: the API doesn't exist.
  if (!mobileApiEnabled() || currentSurface() === "console") return apiError(404, "not_found", "Not found.");
  let response: Response;
  try {
    response = await run();
  } catch (err) {
    response = errorResponse(err);
  }
  // Path only: ids, never personal data (searches send it in the body).
  log.info("api.request", { method: request.method, path: new URL(request.url).pathname, status: response.status, ms: Date.now() - started, auth: kind ?? "none" });
  return response;
}

/** A thrown error as an API answer; anything unexpected goes to the error tracker as a generic 500. */
export function errorResponse(err: unknown): Response {
  if (err instanceof ApiError) return apiError(err.status, err.code, err.message, err.fieldErrors, err.headers);
  if (err instanceof ForbiddenError) return apiError(403, "forbidden", err.message);
  log.error("api.error", { error: err });
  Sentry.captureException(err);
  return apiError(500, "internal", "The server couldn't finish that. Try again.");
}
