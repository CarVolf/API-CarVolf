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
// "/two-factor": the console's two-step sign-in set-up, the one page open before it's done.
const SHARED_PREFIXES = ["/login", "/set-password", "/change-password", "/two-factor", "/no-access", "/api/auth", "/api/health", "/api/cron/"];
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

export const NO_GARAGE_ACCESS = "This account has no garage access. Ask your Garage Admin to add you as staff.";
export const GARAGE_ONLY = "This page is for CarVolf staff. Sign in at your garage's CarVolf Garage page.";

/** What a person may sign in to, read live from the database after their password is checked. */
export type SignInAccess = {
  /** Their console admin record's status, or null when they have none. */
  consoleAdmin: "active" | "invited" | "disabled" | null;
  /** An active staff record in a garage that hasn't been deleted. */
  garageStaff: boolean;
};

/**
 * Who may sign in here. Access to each app is provisioned separately and never implied by the
 * other (G3, docs/security/rbac-permission-matrix.md): the garage app needs an active staff
 * record, the console an active console admin record. Someone with both signs in to each app on
 * its own, with a separate session. Checked after the password, so a refusal never tells a stranger
 * which emails have accounts; the garage refusal reads the same for an admin as for anyone else.
 */
export function signInRefusal(surface: Surface, access: SignInAccess): string | null {
  if (surface === "garage") return access.garageStaff ? null : NO_GARAGE_ACCESS;
  if (surface === "console") return access.consoleAdmin === "active" ? null : GARAGE_ONLY;
  return null;
}
