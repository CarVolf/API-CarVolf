/**
 * Which app this deployment serves. The garage app and the CarVolf console are separate Vercel
 * projects built from the same code; APP_SURFACE tells them apart:
 *
 *   garage   garage.carvolf.com: the garage app. /admin is not served; console admins can't sign in.
 *   console  the CarVolf console: /admin and its sign-in. Garage pages open only in support mode;
 *            garage staff can't sign in.
 *   all      local development and tests: both apps on one server (the old behaviour).
 *
 * Production must set garage or console (src/env.ts). Pure, so the proxy, the auth hooks and the
 * page guards share one set of rules, and tests cover them directly.
 */
export const SURFACES = ["garage", "console", "all"] as const;
export type Surface = (typeof SURFACES)[number];

export function appSurface(source: Record<string, string | undefined> = process.env): Surface {
  const v = source.APP_SURFACE?.trim();
  return v === "garage" || v === "console" ? v : "all";
}

export const isConsolePath = (path: string) => path === "/admin" || path.startsWith("/admin/");

/** Pages and endpoints both apps serve: sign-in, password pages, health, auth API. */
const SHARED_PREFIXES = ["/login", "/set-password", "/change-password", "/no-access", "/api/auth", "/api/health", "/api/cron/"];
const isShared = (path: string) => SHARED_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`) || path.startsWith(`${p}?`));

export type RouteDecision = { kind: "pass" } | { kind: "redirect"; to: string } | { kind: "not-found" };

/**
 * Where a request may go on this surface, before any sign-in check. `inSupport` is whether the
 * CarVolf support cookie is present (the page guards re-check it against the live admin record).
 */
export function routeFor(surface: Surface, path: string, inSupport: boolean): RouteDecision {
  if (surface === "all") return { kind: "pass" };
  if (surface === "garage") return isConsolePath(path) ? { kind: "not-found" } : { kind: "pass" };
  // console
  // "/" picks the person's home: the garage in support mode (Open Garage lands there), else the console.
  if (path === "/") return inSupport ? { kind: "pass" } : { kind: "redirect", to: "/admin" };
  if (isConsolePath(path) || isShared(path) || inSupport) return { kind: "pass" };
  return { kind: "redirect", to: "/admin" };
}

export const CONSOLE_ONLY = "This account signs in at the CarVolf console, not the garage app.";
export const GARAGE_ONLY = "This page is for CarVolf staff. Sign in at your garage's CarVolf Garage page.";

/**
 * Who may sign in here, given the person's console admin record (null when they have none).
 * Garage app: anyone except console admins (active or invited; a disabled admin is back to being
 * garage staff only). Console: active console admins only.
 */
export function signInRefusal(surface: Surface, admin: { status: "active" | "invited" | "disabled" } | null): string | null {
  if (surface === "garage") return admin && admin.status !== "disabled" ? CONSOLE_ONLY : null;
  if (surface === "console") return admin?.status === "active" ? null : GARAGE_ONLY;
  return null;
}
