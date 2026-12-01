import "server-only";
import { after } from "next/server";

/**
 * Run an email job once the response has gone (next/server `after`), so the counter never waits
 * on the email service. Outside a request (tests, scripts) there's nothing to send after.
 */
export function emailAfterResponse(job: () => Promise<void>) {
  if (process.env.NODE_ENV === "test") return;
  try {
    after(job);
  } catch {
    // Not inside a request: skip rather than fail the business action.
  }
}
