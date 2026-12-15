import "server-only";
import type { ActionResult } from "../../lib/action";
import { fromAction, ok } from "./handler";

/*
 * Shared by the mobile API's create routes (POST /job-cards, /estimates, /invoices) and their
 * pickers. The web's own server actions still do every check (assertCan, Zod, the business rules);
 * these helpers only shape the request and the answer.
 */

/** The search text from a `{ "q": "…" }` body. Searches go in bodies so names and plates stay out of URLs. */
export function searchText(body: Record<string, unknown>): string {
  return typeof body.q === "string" ? body.q.trim().slice(0, 100) : "";
}

/**
 * The app's form over the web form's blank values. Fields the app doesn't send keep the web's
 * defaults; the action's schema still validates the result and drops anything unknown.
 */
export function overDefaults<T extends object>(defaults: T, body: Record<string, unknown>): T {
  const picked: Record<string, unknown> = {};
  for (const key of Object.keys(defaults)) if (key in body) picked[key] = body[key];
  return { ...defaults, ...picked };
}

/** A create action's result: 201 when it made the record, otherwise as fromAction. */
export function createdFrom<T>(result: ActionResult<T>): Response {
  return result.ok ? ok(result.data ?? null, { status: 201, message: result.message }) : fromAction(result);
}
