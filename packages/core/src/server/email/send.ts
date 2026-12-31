import "server-only";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { RenderedEmail } from "./layout";

/*
 * Sends one email through Resend's HTTP API (no SDK). Call it after the database transaction
 * has committed: a failed email never undoes the change, and the UI still shows any link to
 * copy by hand.
 *
 * - RESEND_API_KEY and EMAIL_FROM set: sends.
 * - Not set, outside production: writes the email to .emails/ (HTML and text) so it can be
 *   opened and checked, and logs where.
 * - Not set in production: skips, with a warning in the logs.
 */

export type SendResult = { sent: true; id: string } | { sent: false; reason: string };

export type Outgoing = RenderedEmail & {
  to: string;
  /** Display name before the platform address: "Shree Auto Care via CarVolf". */
  fromName?: string;
  /** Replies go to the garage, not the no-reply address. */
  replyTo?: string | null;
  /** Groups the email in logs: "invite", "invoice"… */
  tag: string;
  /** Files the email service fetches from these absolute URLs and attaches. */
  attachments?: { filename: string; url: string }[];
  /** Keeps the address, and the email service's own message (which can quote it), out of the logs. */
  unnamed?: boolean;
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Why email can't go out from this server: the settings it needs aren't there. */
export const NOT_SET_UP = "Email isn't set up on this server: RESEND_API_KEY and EMAIL_FROM are missing. Add them to the deploy's environment and redeploy.";

/** Whether an email can go anywhere: sent by the service or, outside production, written to a file. */
export const emailAvailable = () => Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM) || process.env.NODE_ENV !== "production";

/**
 * What went wrong, in words a Super Admin can act on, from the email service's answer. Resend's
 * messages carry no secrets (key, recipients' data), so the original is kept in brackets.
 */
export function sendFailureReason(status: number, message: string | undefined, from: string): string {
  const said = (message ?? "").trim().slice(0, 200);
  const domain = (from.match(/<([^>]+)>/)?.[1] ?? from).split("@")[1] ?? from;
  if (/domain.*not verified|verify a domain|not verified.*domain/i.test(said)) return `The sender domain ${domain} isn't verified with the email service. Verify it in Resend → Domains (add its DNS records), then try again.`;
  if (status === 401 || /api key/i.test(said)) return `The email service didn't accept the API key. Check RESEND_API_KEY on this server.${said ? ` (${said})` : ""}`;
  if (status === 422 && /from/i.test(said)) return `EMAIL_FROM isn't a sender address the email service accepts.${said ? ` (${said})` : ""}`;
  if (status === 429) return "The email service is limiting how fast emails go out. Try again in a minute.";
  return `The email service refused the message (${status}${said ? `: ${said}` : ""}).`;
}

function fromHeader(name: string | undefined, from: string): string {
  if (!name) return from;
  const address = from.match(/<([^>]+)>/)?.[1] ?? from;
  return `${name.replace(/["<>]/g, "")} <${address}>`;
}

export async function sendEmail(msg: Outgoing): Promise<SendResult> {
  if (!EMAIL.test(msg.to)) return { sent: false, reason: "No valid email address." };
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  const what = msg.unnamed ? msg.tag : `${msg.tag} to ${msg.to}`;

  if (!key || !from) {
    if (process.env.NODE_ENV === "test") return { sent: false, reason: "Not sent in tests." };
    if (process.env.NODE_ENV === "production") {
      console.warn(`[email] ${what} not sent: RESEND_API_KEY / EMAIL_FROM not set`);
      return { sent: false, reason: NOT_SET_UP };
    }
    const dir = process.env.LOCAL_EMAIL_DIR ?? path.join(process.cwd(), ".emails");
    const id = `${new Date().toISOString().replace(/[:.]/g, "-")}-${msg.tag}-${randomUUID().slice(0, 8)}`;
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, `${id}.html`), msg.html);
    const files = msg.attachments?.length ? `Attachments:\n${msg.attachments.map((a) => `  ${a.filename} (${a.url})`).join("\n")}\n` : "";
    await writeFile(path.join(dir, `${id}.txt`), `To: ${msg.to}\nSubject: ${msg.subject}\n${files}\n${msg.text}`);
    console.info(`[email] ${what} written to ${path.join(dir, id)}.html`);
    return { sent: true, id };
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: fromHeader(msg.fromName, from),
        to: [msg.to],
        subject: msg.subject,
        html: msg.html,
        text: msg.text,
        reply_to: msg.replyTo && EMAIL.test(msg.replyTo) ? msg.replyTo : undefined,
        tags: [{ name: "type", value: msg.tag.replace(/[^a-z0-9_-]/gi, "_") }],
        attachments: msg.attachments?.length ? msg.attachments.map((a) => ({ filename: a.filename, path: a.url })) : undefined,
      }),
      // Fetching attachments takes the service longer.
      signal: AbortSignal.timeout(msg.attachments?.length ? 30_000 : 10_000),
    });
    const body = (await res.json().catch(() => ({}))) as { id?: string; name?: string; message?: string };
    if (!res.ok || !body.id) {
      // `name` is the kind of error ("daily_quota_exceeded").
      console.error(`[email] ${what} failed: ${res.status} ${(msg.unnamed ? body.name : body.message) ?? ""}`);
      return { sent: false, reason: sendFailureReason(res.status, body.message, from) };
    }
    return { sent: true, id: body.id };
  } catch (err) {
    console.error(`[email] ${what} failed`, msg.unnamed ? (err instanceof Error ? err.name : "unknown") : err);
    return { sent: false, reason: "The email service didn't answer in time. Try again." };
  }
}

/**
 * Many emails at once (CarVolf to garage owners): Resend's batch endpoint, 100 per call.
 * Without a key, or when the emails carry files, it falls back to sendEmail one by one.
 */
export async function sendEmailBatch(msgs: Outgoing[]): Promise<{ sent: number; failed: number; reason?: string }> {
  const valid = msgs.filter((m) => EMAIL.test(m.to));
  let sent = 0;
  let failed = msgs.length - valid.length;
  /** The first failure's reason, so the person sending sees why. */
  let reason: string | undefined = failed ? "Some addresses aren't valid email addresses." : undefined;
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  // The bulk endpoint takes no attachments: emails with files go one at a time, paced under the
  // service's default 2 requests a second.
  const withFiles = valid.some((m) => m.attachments?.length);
  if (!key || !from || withFiles) {
    for (const [i, m] of valid.entries()) {
      if (withFiles && key && from && i > 0) await new Promise((r) => setTimeout(r, 550));
      const r = await sendEmail(m);
      if (r.sent) sent++;
      else {
        failed++;
        reason ??= r.reason;
      }
    }
    return { sent, failed, reason };
  }
  for (let i = 0; i < valid.length; i += 100) {
    const chunk = valid.slice(i, i + 100);
    try {
      const res = await fetch("https://api.resend.com/emails/batch", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify(
          chunk.map((m) => ({
            from: fromHeader(m.fromName, from),
            to: [m.to],
            subject: m.subject,
            html: m.html,
            text: m.text,
            reply_to: m.replyTo && EMAIL.test(m.replyTo) ? m.replyTo : undefined,
            tags: [{ name: "type", value: m.tag.replace(/[^a-z0-9_-]/gi, "_") }],
          })),
        ),
        signal: AbortSignal.timeout(30_000),
      });
      const body = (await res.json().catch(() => ({}))) as { data?: { id: string }[]; message?: string };
      if (!res.ok) {
        console.error(`[email] batch of ${chunk.length} failed: ${res.status} ${body.message ?? ""}`);
        failed += chunk.length;
        reason ??= sendFailureReason(res.status, body.message, from);
      } else {
        sent += body.data?.length ?? chunk.length;
        failed += chunk.length - (body.data?.length ?? chunk.length);
      }
    } catch (err) {
      console.error(`[email] batch of ${chunk.length} failed`, err);
      failed += chunk.length;
      reason ??= "The email service didn't answer in time. Try again.";
    }
  }
  return { sent, failed, reason };
}
