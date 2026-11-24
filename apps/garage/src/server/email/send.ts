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
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function fromHeader(name: string | undefined, from: string): string {
  if (!name) return from;
  const address = from.match(/<([^>]+)>/)?.[1] ?? from;
  return `${name.replace(/["<>]/g, "")} <${address}>`;
}

export async function sendEmail(msg: Outgoing): Promise<SendResult> {
  if (!EMAIL.test(msg.to)) return { sent: false, reason: "No valid email address." };
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;

  if (!key || !from) {
    if (process.env.NODE_ENV === "test") return { sent: false, reason: "Not sent in tests." };
    if (process.env.NODE_ENV === "production") {
      console.warn(`[email] ${msg.tag} to ${msg.to} not sent: RESEND_API_KEY / EMAIL_FROM not set`);
      return { sent: false, reason: "Email isn't set up yet." };
    }
    const dir = process.env.LOCAL_EMAIL_DIR ?? path.join(process.cwd(), ".emails");
    const id = `${new Date().toISOString().replace(/[:.]/g, "-")}-${msg.tag}-${randomUUID().slice(0, 8)}`;
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, `${id}.html`), msg.html);
    await writeFile(path.join(dir, `${id}.txt`), `To: ${msg.to}\nSubject: ${msg.subject}\n\n${msg.text}`);
    console.info(`[email] ${msg.tag} to ${msg.to} written to ${path.join(dir, id)}.html`);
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
      }),
      signal: AbortSignal.timeout(10_000),
    });
    const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!res.ok || !body.id) {
      console.error(`[email] ${msg.tag} to ${msg.to} failed: ${res.status} ${body.message ?? ""}`);
      return { sent: false, reason: "The email service refused the message." };
    }
    return { sent: true, id: body.id };
  } catch (err) {
    console.error(`[email] ${msg.tag} to ${msg.to} failed`, err);
    return { sent: false, reason: "The email service didn't answer." };
  }
}

/**
 * Many emails at once (CarVolf to garage owners): Resend's batch endpoint, 100 per call.
 * Without a key it falls back to sendEmail one by one (local files outside production).
 */
export async function sendEmailBatch(msgs: Outgoing[]): Promise<{ sent: number; failed: number }> {
  const valid = msgs.filter((m) => EMAIL.test(m.to));
  let sent = 0;
  let failed = msgs.length - valid.length;
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!key || !from) {
    for (const m of valid) {
      if ((await sendEmail(m)).sent) sent++;
      else failed++;
    }
    return { sent, failed };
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
      } else {
        sent += body.data?.length ?? chunk.length;
        failed += chunk.length - (body.data?.length ?? chunk.length);
      }
    } catch (err) {
      console.error(`[email] batch of ${chunk.length} failed`, err);
      failed += chunk.length;
    }
  }
  return { sent, failed };
}
