import "server-only";
import { consoleApiEnabled } from "../../env";
import { currentSurface, surfaceRoute } from "../surface";
import type { PlatformArea } from "@bms-carvolf/config/modules";
import { isBearerRequest } from "../auth/bearer";
import { recordSecurityEventSafely, withAuditClient } from "../auth/security-events";
import { assertPlatform, getContext, type PlatformContext } from "../auth/session";
import { log } from "../observability/logger";
import { limitByUser, RATE_LIMITS } from "../rate-limit";
import { ApiError, apiError, errorResponse, rateLimited, type RouteContext } from "./handler";

/*
 * The CarVolf Console app's API (/api/console/v1, docs/architecture/console-mobile-api.md). Every
 * route.ts under src/app/api/console/v1 exports handlers made by consoleRoute or publicConsoleRoute
 * (guardrail: tests/guardrails/api-console-routes.test.ts), so each request gets the same checks:
 * the API is switched on, this is the console, the caller uses a bearer token (never a cookie), the
 * account is an active console admin with the route's area, and the per-person rate limit.
 *
 * The console's read queries don't check access themselves (their pages do), so the area check here
 * is the only one a read gets. Writes go through the existing server actions, which check again.
 */

type Params = Record<string, string | string[]>;
type RouteHandler<P extends Params> = (request: Request, route: RouteContext<P>) => Promise<Response>;

export type ConsoleRouteOptions = {
  /**
   * The console area the route belongs to, checked with assertPlatform before the handler runs.
   * null only for routes any console admin may use (/me, /overview, sign-out); say so explicitly.
   */
  area: PlatformArea | null;
  /** Super Admins only. */
  superAdmin?: boolean;
  /**
   * A POST that only reads (searches send their query in the body, so personal data stays out of
   * URLs). Every other non-GET request is a write and is recorded as console_api_write.
   */
  read?: boolean;
};

const NOT_AN_ADMIN = "This account isn't a CarVolf Console admin.";

/** For sign-in and the code step only: no session yet, so no token check. */
export function publicConsoleRoute<P extends Params = Params>(handler: RouteHandler<P>): RouteHandler<P> {
  return surfaceRoute((request: Request, route: RouteContext<P>) => respond(request, "none", () => handler(request, route)));
}

/** Every other route: an active console admin behind a bearer token, with the route's area. */
export function consoleRoute<P extends Params = Params>(
  options: ConsoleRouteOptions,
  handler: (request: Request, ctx: PlatformContext, route: RouteContext<P>) => Promise<Response>,
): RouteHandler<P> {
  return surfaceRoute((request: Request, route: RouteContext<P>) =>
    respond(request, "user", async () => {
      // Cookies are never accepted here, so a browser can't be made to call the API (no CSRF).
      if (!isBearerRequest(request.headers)) throw new ApiError(401, "unauthenticated", "Sign in again.");
      const ctx = await getContext();
      if (!ctx) throw new ApiError(401, "unauthenticated", "Sign in again.");
      if (ctx.mustChangePassword) throw new ApiError(403, "password_change_required", "Change your temporary password in the CarVolf Console on the web, then sign in again.");
      if (ctx.mustSetUpMfa) throw new ApiError(403, "mfa_setup_required", "Set up two-step sign-in in the CarVolf Console on the web, then sign in again.");
      if (!ctx.platform) throw new ApiError(403, "forbidden", NOT_AN_ADMIN);
      // The area (and Super Admin) check, before the handler: reads have no other.
      const admin = await assertPlatform(options.area ?? undefined, { superAdmin: options.superAdmin });
      const limited = await limitByUser("console-api", admin.user.id, RATE_LIMITS.consoleApiUser);
      if (!limited.allowed) return rateLimited(limited, "Too many requests. Wait a minute and try again.");

      const write = request.method !== "GET" && request.method !== "HEAD" && !options.read;
      let response: Response;
      try {
        response = await handler(request, admin, route);
      } catch (err) {
        response = errorResponse(err);
      }
      if (write) {
        const path = new URL(request.url).pathname;
        await recordSecurityEventSafely({
          event: "console_api_write",
          userId: admin.user.id,
          headers: request.headers,
          // The route's pattern, never a body: ids become [id], the first one is the record changed.
          detail: { method: request.method, route: routePattern(path), status: response.status, entityId: path.match(UUID)?.[0] ?? null },
        });
      }
      return response;
    }));
}

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

/** "/api/console/v1/garages/<uuid>/status" → "/garages/[id]/status". */
export function routePattern(pathname: string): string {
  return pathname.replace(/^\/api\/console\/v1/, "").replace(new RegExp(UUID.source, "gi"), "[id]") || "/";
}

/** Whether this deployment serves the console API: switched on, and the console (or local development). */
export function consoleApiServed(): boolean {
  const surface = currentSurface();
  return consoleApiEnabled() && (surface === "console" || surface === "all");
}

async function respond(request: Request, auth: "user" | "none", run: () => Promise<Response>): Promise<Response> {
  const started = Date.now();
  // Off (the default) or on the garage deployment: the API doesn't exist.
  if (!consoleApiServed()) return apiError(404, "not_found", "Not found.");
  let response: Response;
  try {
    // Security events written while serving this request say they came from the app.
    response = await withAuditClient("console_app", run);
  } catch (err) {
    response = errorResponse(err);
  }
  // Path only: ids, never personal data (searches send it in the body).
  log.info("api.request", { api: "console", method: request.method, path: new URL(request.url).pathname, status: response.status, ms: Date.now() - started, auth });
  return response;
}

export { NOT_AN_ADMIN };
