import "server-only";
import { garageAppUrl } from "@/env";
import { formatDate, formatINR } from "@/lib/format";
import { renderEmail, type EmailBlock, type EmailBrand, type RenderedEmail } from "./layout";

/*
 * Every email CarVolf sends, as content for the shared layout. Account emails carry CarVolf's
 * brand; customer emails carry the garage's name and icon with "Powered by CarVolf".
 */

const abs = (url: string) => (/^https?:\/\//i.test(url) ? url : new URL(url, garageAppUrl()).toString());

export function carvolfBrand(): EmailBrand {
  return {
    name: "CarVolf Garage",
    logoUrl: abs("/brand/carvolf-logo-email.png"),
    footer: ["Garage management for Indian workshops", new URL(garageAppUrl()).host],
    poweredBy: false,
  };
}

export type GarageSender = { name: string; iconUrl: string | null; address?: string | null; phone?: string | null; email?: string | null };

export function garageBrand(g: GarageSender): EmailBrand {
  return {
    name: g.name,
    logoUrl: g.iconUrl ? abs(g.iconUrl) : null,
    footer: [g.address ?? "", [g.phone, g.email].filter(Boolean).join(" · ")].filter(Boolean),
    poweredBy: true,
  };
}

const hours = (ms: number) => Math.round(ms / 3_600_000);
const expiry = (ms: number) => (ms >= 48 * 3_600_000 ? `${Math.round(ms / 86_400_000)} days` : `${hours(ms)} hours`);

// ---------- Account emails ----------

/** Garage owner, garage staff or console admin invite with the set-password link. */
export function inviteEmail(p: { name: string; garageName: string | null; roleName: string; url: string; validForMs: number }): RenderedEmail {
  const where = p.garageName ? p.garageName : "the CarVolf console";
  return renderEmail(carvolfBrand(), {
    subject: p.garageName ? `You're invited to ${p.garageName} on CarVolf Garage` : "Your CarVolf console account",
    preheader: `Set your password to start using ${where}.`,
    heading: p.garageName ? `Join ${p.garageName}` : "Set up your console account",
    greeting: `Hi ${p.name},`,
    blocks: [
      { kind: "text", text: `You've been added to ${where} as ${p.roleName}. Choose your password to sign in.` },
      { kind: "details", rows: [["Role", p.roleName], ...(p.garageName ? ([["Garage", p.garageName]] as [string, string][]) : [])] },
    ],
    cta: { label: "Set My Password", url: p.url },
    after: `This link works once and expires in ${expiry(p.validForMs)}. If you weren't expecting it, you can ignore this email.`,
  });
}

/** A one-time password reset link created by a Garage Admin or Super Admin. */
export function passwordResetEmail(p: { name: string; url: string; validForMs: number; requestedBy?: string | null }): RenderedEmail {
  return renderEmail(carvolfBrand(), {
    subject: "Reset your CarVolf Garage password",
    preheader: "Choose a new password with this one-time link.",
    heading: "Reset your password",
    greeting: `Hi ${p.name},`,
    blocks: [{ kind: "text", text: `${p.requestedBy ? `${p.requestedBy} asked for a password reset for you.` : "A password reset was asked for your account."} Choose a new password with the button below.` }],
    cta: { label: "Choose a New Password", url: p.url },
    after: `This link works once and expires in ${expiry(p.validForMs)}. If you didn't expect this, tell your Garage Admin; your current password still works until the link is used.`,
  });
}

// ---------- Customer emails ----------

export type DocumentLine = { description: string; quantity: string; amountPaise: number };

/** Estimate, invoice or payment receipt for the car owner. */
export function documentEmail(
  sender: GarageSender,
  p: {
    kind: "estimate" | "invoice" | "receipt";
    customerName: string;
    number: string;
    vehicle: string;
    date: Date | string;
    lines: DocumentLine[];
    totals: { label: string; paise: number; strong?: boolean }[];
    /** Estimate: valid until; invoice: due by. */
    until?: Date | string | null;
    balancePaise?: number;
    method?: string | null;
    link?: string | null;
  },
): RenderedEmail {
  const noun = p.kind === "estimate" ? "Estimate" : p.kind === "invoice" ? "Invoice" : "Payment Receipt";
  const total = p.totals.find((t) => t.strong) ?? p.totals[p.totals.length - 1];
  const intro =
    p.kind === "estimate"
      ? `Here is the estimate for your ${p.vehicle}. Please review it and let us know if we should go ahead.`
      : p.kind === "invoice"
        ? `Here is the invoice for the work on your ${p.vehicle}.`
        : `Thank you. We've received your payment for your ${p.vehicle}.`;
  const details: [string, string][] = [
    [`${noun} No.`, p.number],
    ["Vehicle", p.vehicle],
    ["Date", formatDate(p.date)],
  ];
  if (p.until) details.push([p.kind === "estimate" ? "Valid Until" : "Due By", formatDate(p.until)]);
  if (p.method) details.push(["Paid By", p.method]);
  if (p.balancePaise != null) details.push(["Balance Due", formatINR(p.balancePaise / 100)]);
  const blocks: EmailBlock[] = [{ kind: "text", text: intro }, { kind: "details", rows: details }];
  if (p.lines.length) {
    blocks.push({
      kind: "lines",
      head: ["Item", "Qty", "Amount"],
      rows: p.lines.map((l) => [l.description, l.quantity, formatINR(l.amountPaise / 100)]),
      totals: p.totals.map((t) => [t.label, formatINR(t.paise / 100), t.strong]),
    });
  }
  return renderEmail(garageBrand(sender), {
    subject: `${noun} ${p.number} from ${sender.name}${total ? ` · ${formatINR(total.paise / 100)}` : ""}`,
    preheader: `${noun} ${p.number} for your ${p.vehicle}${total ? `: ${formatINR(total.paise / 100)}` : ""}.`,
    heading: `${noun} ${p.number}`,
    greeting: `Dear ${p.customerName},`,
    blocks,
    cta: p.link ? { label: `View ${noun}`, url: p.link } : undefined,
    after: `Questions? Reply to this email${sender.phone ? ` or call ${sender.phone}` : ""}.`,
  });
}

export type JobEvent = "checked_in" | "estimate_ready" | "ready_for_delivery";

const JOB_COPY: Record<JobEvent, { subject: string; heading: string; text: string }> = {
  checked_in: { subject: "Your vehicle is checked in", heading: "We've received your vehicle", text: "Your vehicle is checked in. We'll keep you posted as the work goes on." },
  estimate_ready: { subject: "Your estimate is ready", heading: "Your estimate is ready", text: "We've inspected your vehicle and the estimate is ready for your approval." },
  ready_for_delivery: { subject: "Your vehicle is ready", heading: "Your vehicle is ready for pickup", text: "The work is done and your vehicle is ready. Please bring this Job ID when you collect it." },
};

/** A job progress update for the car owner. */
export function jobUpdateEmail(
  sender: GarageSender,
  p: { event: JobEvent; customerName: string; vehicle: string; jobNumber: string; rows?: [string, string][]; note?: string | null; link?: string | null },
): RenderedEmail {
  const copy = JOB_COPY[p.event];
  return renderEmail(garageBrand(sender), {
    subject: `${copy.subject} · ${p.vehicle}`,
    preheader: `${copy.text} Job ID ${p.jobNumber}.`,
    heading: copy.heading,
    greeting: `Dear ${p.customerName},`,
    blocks: [
      { kind: "text", text: copy.text },
      { kind: "details", rows: [["Vehicle", p.vehicle], ["Job ID", p.jobNumber], ...(p.rows ?? [])] },
      ...(p.note ? [{ kind: "note" as const, text: p.note }] : []),
    ],
    cta: p.link ? { label: p.event === "estimate_ready" ? "View Estimate" : "View Details", url: p.link } : undefined,
    after: `Questions? Reply to this email${sender.phone ? ` or call ${sender.phone}` : ""}.`,
  });
}

/** Thank-you after the visit with the rating link (Completed Jobs → Email). */
export function ratingRequestEmail(sender: GarageSender, p: { customerName: string; vehicle: string; jobNumber: string; url: string }): RenderedEmail {
  return renderEmail(garageBrand(sender), {
    subject: `How was your visit to ${sender.name}?`,
    preheader: `Rate the service on your ${p.vehicle}. It takes a few seconds.`,
    heading: "Thank you for your visit",
    greeting: `Dear ${p.customerName},`,
    blocks: [
      { kind: "text", text: `Thank you for servicing your ${p.vehicle} with us. Please rate the service and the garage; it takes a few seconds and helps us improve.` },
      { kind: "details", rows: [["Vehicle", p.vehicle], ["Job ID", p.jobNumber]] },
    ],
    cta: { label: "Rate Your Visit", url: p.url },
    after: "No login needed. To confirm it's you, the page asks for the last 4 digits of your mobile number.",
  });
}

// ---------- CarVolf to garage owners ----------

export const OWNER_EMAIL_KINDS = ["update", "approval", "offer", "password_reset"] as const;
export type OwnerEmailKind = (typeof OWNER_EMAIL_KINDS)[number];

/** An update, approval notice or offer from CarVolf to a Garage Admin. */
export function ownerMessageEmail(p: {
  kind: Exclude<OwnerEmailKind, "password_reset">;
  name: string;
  garageName: string;
  subject: string;
  heading: string;
  message: string;
  cta?: { label: string; url: string } | null;
  offerCode?: string | null;
  validTill?: Date | string | null;
  unsubscribeUrl?: string | null;
}): RenderedEmail {
  const blocks: EmailBlock[] = p.message
    .split(/\n{2,}/)
    .map((para) => para.trim())
    .filter(Boolean)
    .map((text) => ({ kind: "text" as const, text }));
  if (p.offerCode) blocks.push({ kind: "code", label: p.validTill ? `Use this code by ${formatDate(p.validTill)}` : "Use this code", code: p.offerCode });
  else if (p.validTill) blocks.push({ kind: "note", text: `Valid till ${formatDate(p.validTill)}.` });
  return renderEmail(carvolfBrand(), {
    subject: p.subject,
    preheader: p.message.replace(/\s+/g, " ").slice(0, 120),
    heading: p.heading,
    greeting: `Hi ${p.name},`,
    blocks,
    cta: p.cta ?? undefined,
    after:
      p.kind === "offer"
        ? `You're getting this because ${p.garageName} uses CarVolf Garage.${p.unsubscribeUrl ? ` Don't want offers? Unsubscribe: ${p.unsubscribeUrl}` : ""}`
        : `Sent to the Garage Admins of ${p.garageName}.`,
  });
}

/** Sent automatically when CarVolf approves a garage. */
export function garageApprovedEmail(p: { name: string; garageName: string; garageCode: string; status: string; signInUrl: string }): RenderedEmail {
  return renderEmail(carvolfBrand(), {
    subject: `${p.garageName} is approved on CarVolf Garage`,
    preheader: "Your garage is approved. Sign in to start creating job cards.",
    heading: "Your garage is approved",
    greeting: `Hi ${p.name},`,
    blocks: [
      { kind: "text", text: `${p.garageName} is now live on CarVolf Garage. You can create job cards, estimates and invoices.` },
      { kind: "details", rows: [["Garage", p.garageName], ["Garage Code", p.garageCode], ["Status", p.status]] },
    ],
    cta: { label: "Sign In", url: p.signInUrl },
    after: "Questions? Reply to this email and the CarVolf team will help.",
  });
}
