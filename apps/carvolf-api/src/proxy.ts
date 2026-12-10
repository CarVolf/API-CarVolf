import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";
import { appSurface, routeFor } from "@bms-carvolf/authorization/surface";
import { sessionPolicy } from "@bms-carvolf/authorization/session-policy";

/** CarVolf support mode's cookie (SUPPORT_COOKIE in packages/core/src/server/auth/session.ts, which the proxy can't import). */
const SUPPORT_COOKIE = "cv_support";

/**
 * The checks apps/garage/src/proxy.ts made for these endpoints before they moved here: the
 * surface's routing rules (the console serves garage endpoints only in support mode) and an
 * optimistic "has a session cookie" check. It does NOT validate the session; the handlers do
 * (packages/core/src/server/auth/session.ts).
 *
 * Browsers reach these endpoints through the web app's forwarding, so redirects go to the web app's
 * origin (BETTER_AUTH_URL, the origin people sign in on), never to this app's own host.
 */
export function proxy(request: NextRequest) {
  const surface = appSurface();
  const web = webOrigin(request);
  const route = routeFor(surface, request.nextUrl.pathname, request.cookies.has(SUPPORT_COOKIE));
  if (route.kind === "not-found") return Response.json({ error: { code: "not_found", message: "Not found." } }, { status: 404, headers: { "cache-control": "private, no-store" } });
  if (route.kind === "redirect") return NextResponse.redirect(new URL(route.to, web));
  if (!getSessionCookie(request, { cookiePrefix: sessionPolicy(surface).cookiePrefix })) {
    return NextResponse.redirect(new URL("/login", web));
  }
  return NextResponse.next();
}

export function webOrigin(request: Pick<NextRequest, "nextUrl">, configured = process.env.BETTER_AUTH_URL): string {
  try {
    if (configured) return new URL(configured).origin;
  } catch {
    // Fall through: env.ts refuses a malformed BETTER_AUTH_URL at startup anyway.
  }
  return request.nextUrl.origin;
}

export const config = {
  // The cookie-session endpoints (notifications, backups). Not: auth API, health, cron jobs (own
  // secret) and the mobile APIs (bearer tokens, checked in packages/core/src/server/api/handler.ts
  // and console-handler.ts): the same exclusions apps/garage/src/proxy.ts had.
  matcher: ["/((?!api/auth|api/health|api/cron/|api/v1/|api/console/v1/|_next/|favicon).*)"],
};
