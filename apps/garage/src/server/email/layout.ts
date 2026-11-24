import "server-only";

/*
 * One layout for every email CarVolf sends: account emails (CarVolf branded) and customer
 * emails (the garage's name and icon, "Powered by CarVolf" at the bottom).
 *
 * Email apps ignore stylesheets and CSS variables, so this is table-based HTML with inline
 * styles and hex colours: the design system's tokens written out (CarVolf blue #1C70D4, ink,
 * hairlines). Everything from a garage or customer is HTML-escaped. Every email also gets a
 * plain-text version built from the same parts.
 */

const C = {
  page: "#F4F5F7",
  card: "#FFFFFF",
  ink: "#111827",
  sub: "#4B5563",
  muted: "#6B7280",
  line: "#E5E7EB",
  soft: "#F9FAFB",
  blue: "#1C70D4",
  font: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
};

export function esc(v: string | number | null | undefined): string {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Who the email is from, shown at the top and in the footer. */
export type EmailBrand = {
  name: string;
  /** Absolute URL of the logo or garage icon (PNG/JPG work everywhere; SVG doesn't in Gmail). */
  logoUrl: string | null;
  /** Footer lines: address, phone, email. */
  footer: string[];
  /** Customer emails show "Powered by CarVolf" under the garage's footer. */
  poweredBy: boolean;
};

export type EmailBlock =
  | { kind: "text"; text: string }
  | { kind: "details"; rows: [label: string, value: string][] }
  | { kind: "lines"; head: [string, string, string]; rows: [string, string, string][]; totals: [label: string, value: string, strong?: boolean][] }
  | { kind: "note"; text: string }
  | { kind: "code"; label: string; code: string };

export type EmailContent = {
  subject: string;
  /** Inbox preview line (hidden in the body). */
  preheader: string;
  heading: string;
  greeting?: string;
  blocks: EmailBlock[];
  cta?: { label: string; url: string };
  /** Small print under the button: link expiry, "didn't ask for this?" */
  after?: string;
};

export type RenderedEmail = { subject: string; html: string; text: string };

const p = (text: string, style = "") =>
  `<p style="margin:0 0 16px;font-size:15px;line-height:24px;color:${C.ink};${style}">${esc(text).replace(/\n/g, "<br>")}</p>`;

function blockHtml(b: EmailBlock): string {
  switch (b.kind) {
    case "text":
      return p(b.text);
    case "note":
      return `<div style="margin:0 0 16px;padding:12px 16px;background:${C.soft};border:1px solid ${C.line};border-radius:8px;font-size:14px;line-height:22px;color:${C.sub}">${esc(b.text).replace(/\n/g, "<br>")}</div>`;
    case "code":
      return `<div style="margin:0 0 16px;text-align:center"><div style="font-size:13px;color:${C.muted};margin-bottom:6px">${esc(b.label)}</div><div style="display:inline-block;padding:10px 18px;border:1px solid ${C.line};border-radius:8px;font-family:Menlo,Consolas,monospace;font-size:24px;letter-spacing:6px;color:${C.ink}">${esc(b.code)}</div></div>`;
    case "details":
      return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px;border:1px solid ${C.line};border-radius:8px;border-collapse:separate">${b.rows
        .map(
          ([label, value], i) =>
            `<tr><td style="padding:10px 14px;font-size:14px;color:${C.muted};${i ? `border-top:1px solid ${C.line};` : ""}width:42%">${esc(label)}</td><td style="padding:10px 14px;font-size:14px;color:${C.ink};font-weight:600;${i ? `border-top:1px solid ${C.line};` : ""}">${esc(value)}</td></tr>`,
        )
        .join("")}</table>`;
    case "lines":
      return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px;border-collapse:collapse">
<tr>${b.head.map((h, i) => `<td style="padding:8px 0;font-size:12px;color:${C.muted};border-bottom:1px solid ${C.line};${i ? "text-align:right;" : ""}">${esc(h)}</td>`).join("")}</tr>
${b.rows.map((r) => `<tr>${r.map((c, i) => `<td style="padding:10px 0;font-size:14px;color:${C.ink};border-bottom:1px solid ${C.line};${i ? "text-align:right;white-space:nowrap;padding-left:12px;" : ""}">${esc(c)}</td>`).join("")}</tr>`).join("\n")}
${b.totals.map(([l, v, strong]) => `<tr><td colspan="2" style="padding:6px 0;font-size:14px;color:${strong ? C.ink : C.sub};text-align:right;${strong ? "font-weight:700;" : ""}">${esc(l)}</td><td style="padding:6px 0 6px 12px;font-size:14px;color:${C.ink};text-align:right;white-space:nowrap;${strong ? "font-weight:700;" : ""}">${esc(v)}</td></tr>`).join("\n")}
</table>`;
  }
}

function blockText(b: EmailBlock): string {
  switch (b.kind) {
    case "text":
    case "note":
      return b.text;
    case "code":
      return `${b.label}: ${b.code}`;
    case "details":
      return b.rows.map(([l, v]) => `${l}: ${v}`).join("\n");
    case "lines":
      return [...b.rows.map((r) => `${r[0]}  ${r[1]}  ${r[2]}`), ...b.totals.map(([l, v]) => `${l}: ${v}`)].join("\n");
  }
}

/** Build the HTML and plain-text email. */
export function renderEmail(brand: EmailBrand, c: EmailContent): RenderedEmail {
  const logo = brand.logoUrl
    ? `<img src="${esc(brand.logoUrl)}" alt="${esc(brand.name)}" height="40" style="display:block;height:40px;width:auto;max-width:200px;border:0">`
    : `<span style="font-size:18px;font-weight:700;color:${C.ink}">${esc(brand.name)}</span>`;
  const button = c.cta
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 20px"><tr><td style="border-radius:8px;background:${C.blue}"><a href="${esc(c.cta.url)}" target="_blank" style="display:inline-block;padding:12px 22px;font-size:15px;font-weight:600;color:#FFFFFF;text-decoration:none;border-radius:8px">${esc(c.cta.label)}</a></td></tr></table>
<p style="margin:0 0 16px;font-size:13px;line-height:20px;color:${C.muted}">If the button doesn't work, open this link:<br><a href="${esc(c.cta.url)}" style="color:${C.blue};word-break:break-all">${esc(c.cta.url)}</a></p>`
    : "";
  const footer = brand.footer.filter(Boolean).map(esc).join("<br>");
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(c.subject)}</title></head>
<body style="margin:0;padding:0;background:${C.page};font-family:${C.font};-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(c.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.page}"><tr><td align="center" style="padding:32px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px">
<tr><td style="padding:0 4px 16px">${logo}</td></tr>
<tr><td style="background:${C.card};border:1px solid ${C.line};border-radius:16px;padding:32px 28px">
<h1 style="margin:0 0 16px;font-size:22px;line-height:30px;font-weight:700;color:${C.ink}">${esc(c.heading)}</h1>
${c.greeting ? p(c.greeting) : ""}
${c.blocks.map(blockHtml).join("\n")}
${button}
${c.after ? `<p style="margin:0;font-size:13px;line-height:20px;color:${C.muted}">${esc(c.after)}</p>` : ""}
</td></tr>
<tr><td style="padding:20px 4px 0;font-size:12px;line-height:18px;color:${C.muted}">
<strong style="color:${C.sub}">${esc(brand.name)}</strong>${footer ? `<br>${footer}` : ""}
${brand.poweredBy ? `<br><br>Powered by CarVolf` : ""}
</td></tr>
</table></td></tr></table></body></html>`;

  const text = [
    c.heading,
    "",
    c.greeting,
    "",
    ...c.blocks.flatMap((b) => [blockText(b), ""]),
    c.cta ? `${c.cta.label}: ${c.cta.url}` : "",
    c.after,
    "",
    "—",
    brand.name,
    ...brand.footer,
    brand.poweredBy ? "Powered by CarVolf" : "",
  ]
    .filter((l) => l !== undefined)
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return { subject: c.subject, html, text };
}
