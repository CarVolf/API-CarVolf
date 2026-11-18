import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

/**
 * Optimistic check only: visitors with no session cookie go to /login.
 * It does NOT validate the session or permissions; src/server/auth/session.ts does.
 */
export function proxy(request: NextRequest) {
  if (!getSessionCookie(request)) {
    const url = new URL("/login", request.url);
    // Keep the query too, so a scanned link (e.g. the gate pass QR) resumes after sign-in.
    if (request.nextUrl.pathname !== "/") url.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  // Everything except public pages, auth API, the health check, static files and brand assets.
  // Security headers come from next.config.ts, so they reach excluded paths too.
  matcher: ["/((?!login|forgot-password|reset-password|set-password|no-access|v/|design-system|api/auth|api/health|_next/|brand/|icon.png|apple-icon.png|favicon).*)"],
};
