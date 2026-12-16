#!/usr/bin/env node
/*
 * Export the business and product documents (the .md files in docs/01-business, docs/02-… and so on)
 * to a styled HTML page and an A4 PDF
 * beside each Markdown file. The Markdown stays the source; re-run this after editing it.
 *
 *   node scripts/docs-export.mjs                 # every .md in a numbered docs folder
 *   node scripts/docs-export.mjs docs/01-business/01-business-overview.md
 *   node scripts/docs-export.mjs <file.md> --fragment <out.html>   # page body only (for publishing as a web page)
 *
 * The converter covers what these documents use: headings, paragraphs, bold, inline code, links,
 * bullet and numbered lists, tables, code blocks and horizontal rules. ```mermaid blocks are drawn as
 * diagrams by Mermaid (loaded from the jsDelivr CDN); without network they stay as source text. Status words at the start of
 * a table cell (Available, Planned, Partial, Opportunity, …) and [Confirm] become coloured labels.
 * Brand blocks, one item per line, fields separated by " | " (used by the Brand and Marketing Guide):
 *   ```swatches   Name | #HEX | note                       colour chip with hex, RGB and contrast on white/black
 *   ```logos      path | background | caption | option     logo tile; background light, grey, dark, blue or a
 *                 hex; option clearspace, or dont-stretch, dont-rotate, dont-recolour, dont-shadow, dont-busy
 *   ```type       sj|mono | weight | size px | tracking em | sample | label     type specimen (SJ Pro, Geist Mono)
 * Paths in ```logos are relative to the Markdown file. A `#RRGGBB` code span gets a small colour chip.
 * The PDF is printed by Playwright's Chromium (already a dev dependency for the E2E tests).
 */
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const slug = (s) =>
  s
    .toLowerCase()
    .replace(/<[^>]+>/g, "")
    .replace(/&[a-z]+;/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const STATUS = {
  available: "ok",
  strong: "ok",
  planned: "plan",
  partial: "warn",
  partly: "warn",
  limited: "warn",
  opportunity: "opp",
  yes: "ok",
  no: "off",
};

function inline(text) {
  let s = esc(text);
  s = s.replace(/`(#[0-9A-Fa-f]{6})`/g, '<span class="chip" style="background:$1"></span><code>$1</code>');
  s = s.replace(/`([^`]+)`/g, "<code>$1</code>");
  s = s.replace(/\*\*\[Confirm\]\*\*/g, '<span class="tag tag-confirm">Confirm</span>');
  s = s.replace(/\[Confirm\]/g, '<span class="tag tag-confirm">Confirm</span>');
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, t, href) => `<a href="${href.replace(/\.md(#|$)/, ".html$1")}">${t}</a>`);
  return s;
}

/** A table cell: a leading status word becomes a label, the rest stays text. */
function cell(text) {
  const t = text.trim();
  const m = /^(?:\*\*)?(Available|Strong|Planned|Partial|Partly|Limited|Opportunity|Yes|No)(?![A-Za-z])(?:\*\*)?(.*)$/s.exec(t);
  if (m && STATUS[m[1].toLowerCase()]) {
    const rest = m[2].replace(/^[.,:]?\s*/, "");
    return `<span class="tag tag-${STATUS[m[1].toLowerCase()]}">${m[1]}</span>${rest ? ` <span class="cell-note">${inline(rest)}</span>` : ""}`;
  }
  return inline(t);
}

const splitRow = (line) =>
  line
    .trim()
    .replace(/^\||\|$/g, "")
    .split("|")
    .map((c) => c.trim());


const hexRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
function luminance(hex) {
  const [r, g, b] = hexRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const fields = (line) => line.split(" | ").map((f) => f.trim());

function swatches(lines) {
  const items = lines.map((line) => {
    const [name, hexRaw = "", note = ""] = fields(line);
    const hex = hexRaw.toUpperCase();
    if (!/^#[0-9A-F]{6}$/.test(hex)) return `<div class="sw"><p>${inline(line)}</p></div>`;
    const onWhite = contrast(hex, "#FFFFFF");
    const onBlack = contrast(hex, "#000000");
    const ink = onWhite >= onBlack ? "#FFFFFF" : "#09090B";
    const aa = (r) => (r >= 4.5 ? "AA" : r >= 3 ? "AA large" : "fails");
    return `<div class="sw"><div class="sw-chip" style="background:${hex};color:${ink}"><span>Aa</span></div><div class="sw-body"><strong>${inline(name)}</strong><code>${hex}</code><span>RGB ${hexRgb(hex).join(", ")}</span><span>White text ${onWhite.toFixed(1)}:1 (${aa(onWhite)}) · Black text ${onBlack.toFixed(1)}:1 (${aa(onBlack)})</span>${note ? `<span class="sw-note">${inline(note)}</span>` : ""}</div></div>`;
  });
  return `<div class="sw-grid">${items.join("")}</div>`;
}

const LOGO_BG = { light: "#FFFFFF", grey: "#F6F8F9", dark: "#202020", blue: "#1C70D4", black: "#131416" };
function logos(lines) {
  const items = lines.map((line) => {
    const [src, bg = "light", caption = "", option = ""] = fields(line);
    const dont = option.startsWith("dont-");
    const bgColour = LOGO_BG[bg] ?? (/^#[0-9A-Fa-f]{6}$/.test(bg) ? bg : LOGO_BG.light);
    const busy = option === "dont-busy" ? ` style="background:url('${esc(src.replace(/[^/]+$/, "login-banner.jpg"))}') center/cover"` : ` style="background:${bgColour}"`;
    const img = `<img src="${esc(src)}" alt="${esc(caption)}" class="${option ? `lg-${esc(option)}` : ""}" />`;
    const inner = option === "clearspace" ? `<div class="lg-clear">${img}</div>` : img;
    return `<figure class="lg${dont ? " lg-dont" : ""}"><div class="lg-tile"${busy}>${inner}</div><figcaption>${dont ? '<span class="tag tag-confirm">Don\'t</span> ' : ""}${inline(caption)}</figcaption></figure>`;
  });
  return `<div class="lg-grid">${items.join("")}</div>`;
}

function typeSpecimen(lines) {
  const rows = lines.map((line) => {
    const [family, weight = "400", size = "16", tracking = "0", sample = "", label = ""] = fields(line);
    const face = family === "mono" ? "'Geist Mono', ui-monospace, monospace" : "'SJ Pro', Inter, system-ui, sans-serif";
    const name = family === "mono" ? "Geist Mono" : "SJ Pro";
    return `<div class="ty"><div class="ty-meta"><strong>${inline(label || name)}</strong><span>${name} · ${esc(weight)} · ${esc(size)}px${tracking !== "0" ? ` · tracking ${esc(tracking)}em` : ""}</span></div><div class="ty-sample" style="font-family:${face};font-weight:${Number(weight) || 400};font-size:${Number(size) || 16}px;letter-spacing:${Number(tracking) || 0}em">${inline(sample)}</div></div>`;
  });
  return `<div class="ty-list">${rows.join("")}</div>`;
}

const BLOCKS = { swatches, logos, type: typeSpecimen };

export function mdToHtml(md) {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const out = [];
  const toc = [];
  let i = 0;
  let title = "";
  while (i < lines.length) {
    const line = lines[i];
    if (/^```/.test(line)) {
      const lang = line.slice(3).trim().toLowerCase();
      const body = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i])) body.push(lines[i++]);
      i++;
      if (BLOCKS[lang]) {
        out.push(BLOCKS[lang](body.filter((l) => l.trim() !== "")));
        continue;
      }
      const cls = lang === "mermaid" ? "diagram mermaid" : "diagram";
      out.push(`<div class="scroll figure"><pre class="${cls}">${esc(body.join("\n"))}</pre></div>`);
      continue;
    }
    const h = /^(#{1,4})\s+(.*)$/.exec(line);
    if (h) {
      const level = h[1].length;
      const html = inline(h[2]);
      if (level === 1 && !title) {
        title = h[2];
        out.push(`<h1>${html}</h1>`);
      } else {
        const id = slug(html);
        if (level === 2) toc.push({ id, text: h[2] });
        out.push(`<h${level} id="${id}">${html}</h${level}>`);
      }
      i++;
      continue;
    }
    if (/^---\s*$/.test(line)) {
      out.push('<hr />');
      i++;
      continue;
    }
    if (/^\|/.test(line)) {
      const rows = [];
      while (i < lines.length && /^\|/.test(lines[i])) rows.push(lines[i++]);
      const head = splitRow(rows[0]);
      const body = rows.slice(2).map(splitRow);
      const emptyHead = head.every((c) => c === "");
      const thead = emptyHead ? "" : `<thead><tr>${head.map((c) => `<th>${inline(c)}</th>`).join("")}</tr></thead>`;
      const cls = emptyHead ? ' class="meta"' : "";
      out.push(`<div class="scroll"><table${cls}>${thead}<tbody>${body.map((r) => `<tr>${r.map((c, ci) => (emptyHead && ci === 0 ? `<th scope="row">${inline(c)}</th>` : `<td>${cell(c)}</td>`)).join("")}</tr>`).join("")}</tbody></table></div>`);
      continue;
    }
    if (/^\s*[-*]\s+/.test(line) || /^\s*\d+\.\s+/.test(line)) {
      const ordered = /^\s*\d+\.\s+/.test(line);
      const items = [];
      while (i < lines.length && (ordered ? /^\s*\d+\.\s+/ : /^\s*[-*]\s+/).test(lines[i])) items.push(lines[i++].replace(/^\s*(?:[-*]|\d+\.)\s+/, ""));
      const tag = ordered ? "ol" : "ul";
      out.push(`<${tag}>${items.map((it) => `<li>${inline(it)}</li>`).join("")}</${tag}>`);
      continue;
    }
    if (line.trim() === "") {
      i++;
      continue;
    }
    const para = [];
    while (i < lines.length && lines[i].trim() !== "" && !/^(#|\||```|---|\s*[-*]\s|\s*\d+\.\s)/.test(lines[i])) para.push(lines[i++]);
    out.push(`<p>${inline(para.join(" "))}</p>`);
  }
  return { title, toc, body: out.join("\n") };
}

const CSS = `
:root {
  /* Layout: one reading column with a contents rail on wide screens; tables scroll inside it. */
  /* Brand palette (13 · Brand and Marketing Guide, 5.2): Ink, Steel Grey, Silver, Studio Grey, CarVolf Blue. */
  --bg: #f6f8f9; --paper: #ffffff; --ink: #09090b; --muted: #71717a; --line: #c3cbd6;
  --accent: #1c70d4; --navy: #09090b; --code-bg: #f6f8f9; --red: #ff1619;
  --ok-bg: #e5f4ea; --ok-fg: #1d6b3a; --plan-bg: #e6effb; --plan-fg: #1652a0;
  --warn-bg: #fdf1dc; --warn-fg: #8a5300; --opp-bg: #efeafb; --opp-fg: #5b3aa6;
  --off-bg: #eef1f4; --off-fg: #536274; --confirm-bg: #fde8e8; --confirm-fg: #a42323;
  --font-body: "SJ Pro", "Google Sans Flex", "Google Sans", Inter, system-ui, -apple-system, "Segoe UI", sans-serif;
  --font-mono: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) {
    --bg: #0c131d; --paper: #111a26; --ink: #e6edf5; --muted: #9aabbf; --line: #253446;
    --accent: #5aa2f0; --navy: #cfe0f7; --code-bg: #1a2635;
    --ok-bg: #14321f; --ok-fg: #7fd39d; --plan-bg: #15284a; --plan-fg: #8db9f2; --warn-bg: #3a2a10; --warn-fg: #f0c06b;
    --opp-bg: #2a2045; --opp-fg: #c2aef2; --off-bg: #1d2836; --off-fg: #a3b2c3; --confirm-bg: #3d1717; --confirm-fg: #f2a3a3;
    color-scheme: dark;
  }
}
:root[data-theme="dark"] {
  --bg: #0c131d; --paper: #111a26; --ink: #e6edf5; --muted: #9aabbf; --line: #253446;
  --accent: #5aa2f0; --navy: #cfe0f7; --code-bg: #1a2635;
  --ok-bg: #14321f; --ok-fg: #7fd39d; --plan-bg: #15284a; --plan-fg: #8db9f2; --warn-bg: #3a2a10; --warn-fg: #f0c06b;
  --opp-bg: #2a2045; --opp-fg: #c2aef2; --off-bg: #1d2836; --off-fg: #a3b2c3; --confirm-bg: #3d1717; --confirm-fg: #f2a3a3;
  color-scheme: dark;
}
* { box-sizing: border-box; }
body { background: var(--bg); color: var(--ink); font-family: var(--font-body); font-size: 15px; line-height: 1.6; margin: 0; }
.wrap { display: grid; grid-template-columns: minmax(0, 1fr); gap: 32px; max-width: 1180px; margin: 0 auto;
  padding-block: 40px 64px; padding-left: max(16px, env(safe-area-inset-left, 0px)); padding-right: max(16px, env(safe-area-inset-right, 0px)); }
@media (min-width: 1024px) { .wrap { grid-template-columns: 240px minmax(0, 1fr); } }
nav.toc { display: none; }
@media (min-width: 1024px) {
  nav.toc { display: block; position: sticky; top: calc(24px + env(safe-area-inset-top, 0px)); align-self: start; max-height: calc(100vh - 48px); overflow: auto; font-size: 13px; }
}
nav.toc .brand { font-weight: 500; letter-spacing: 0.3em; text-transform: uppercase; font-size: 11px; color: var(--accent); margin-bottom: 12px; }
nav.toc ol { list-style: none; padding: 0; margin: 0; display: grid; gap: 2px; }
nav.toc a { display: block; padding: 5px 10px; border-radius: 6px; color: var(--muted); text-decoration: none; }
nav.toc a:hover { background: var(--paper); color: var(--ink); }
article { background: var(--paper); border: 1px solid var(--line); border-radius: 16px; padding: 40px clamp(20px, 4vw, 56px); min-width: 0; }
article > * { max-width: 78ch; }
article > .scroll, article > hr { max-width: none; }
h1 { font-size: clamp(26px, 3.2vw, 34px); line-height: 1.2; margin: 0 0 20px; color: var(--navy); text-wrap: balance; letter-spacing: -0.01em; }
h2 { font-size: 22px; margin: 44px 0 12px; color: var(--navy); text-wrap: balance; scroll-margin-top: 24px; padding-top: 20px; border-top: 1px solid var(--line); }
h3 { font-size: 17px; margin: 28px 0 8px; color: var(--ink); scroll-margin-top: 24px; }
h4 { font-size: 15px; margin: 20px 0 6px; }
p, li { color: var(--ink); }
p { margin: 0 0 12px; }
ul, ol { margin: 0 0 14px; padding-left: 22px; display: grid; gap: 4px; }
a { color: var(--accent); }
strong { font-weight: 650; }
code { font-family: var(--font-mono); font-size: 0.86em; background: var(--code-bg); padding: 1px 5px; border-radius: 4px; }
hr { border: 0; height: 0; margin: 8px 0; }
.scroll { overflow-x: auto; margin: 12px 0 20px; }
table { border-collapse: separate; border-spacing: 0; width: 100%; font-size: 13.5px; border: 1px solid var(--line); border-radius: 10px; overflow: hidden; }
th, td { text-align: left; vertical-align: top; padding: 9px 12px; border-bottom: 1px solid var(--line); }
thead th { background: var(--code-bg); color: var(--muted); font-weight: 600; font-size: 12px; letter-spacing: 0.03em; white-space: nowrap; }
tbody tr:last-child > * { border-bottom: 0; }
td:first-child { white-space: nowrap; font-variant-numeric: tabular-nums; }
table.meta th[scope="row"] { width: 160px; color: var(--muted); font-weight: 600; background: var(--code-bg); }
table.meta td:first-child { white-space: normal; }
.tag { display: inline-block; font-size: 11.5px; font-weight: 650; line-height: 1; padding: 4px 7px; border-radius: 6px; white-space: nowrap; vertical-align: 1px; }
.tag-ok { background: var(--ok-bg); color: var(--ok-fg); }
.tag-plan { background: var(--plan-bg); color: var(--plan-fg); }
.tag-warn { background: var(--warn-bg); color: var(--warn-fg); }
.tag-opp { background: var(--opp-bg); color: var(--opp-fg); }
.tag-off { background: var(--off-bg); color: var(--off-fg); }
.tag-confirm { background: var(--confirm-bg); color: var(--confirm-fg); }
.cell-note { color: var(--ink); }
pre.mermaid { background: var(--paper); border: 1px solid var(--line); text-align: center; }
pre.mermaid[data-processed] { font-family: inherit; white-space: normal; }
pre.mermaid svg { max-width: 100%; height: auto; }
pre.diagram { font-family: var(--font-mono); font-size: 12.5px; line-height: 1.45; background: var(--code-bg); padding: 16px 18px; border-radius: 10px; margin: 0; color: var(--ink); }
.legend { display: flex; flex-wrap: wrap; gap: 8px; margin: 0 0 24px; font-size: 13px; color: var(--muted); align-items: center; }
.foot { margin-top: 40px; padding-top: 16px; border-top: 1px solid var(--line); font-size: 12.5px; color: var(--muted); }
:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
@media print {
  @page { size: A4; margin: 16mm 14mm 18mm; }
  :root { --bg: #fff; --paper: #fff; }
  body { font-size: 10.5pt; background: #fff; }
  .wrap { display: block; padding: 0; max-width: none; }
  nav.toc { display: none !important; }
  article { border: 0; padding: 0; border-radius: 0; }
  article > * { max-width: none; }
  h2 { break-after: avoid; page-break-after: avoid; margin-top: 28px; }
  h3 { break-after: avoid; }
  tr, pre, .figure { break-inside: avoid; }
  table { font-size: 9pt; }
  .scroll { overflow: visible; }
  a { color: inherit; text-decoration: none; }
}
.chip { display: inline-block; width: 0.9em; height: 0.9em; border-radius: 3px; border: 1px solid rgba(0,0,0,0.15); vertical-align: -0.1em; margin-right: 4px; }
.sw-grid, .lg-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 12px; margin: 12px 0 20px; max-width: none !important; }
.sw { border: 1px solid var(--line); border-radius: 12px; overflow: hidden; background: var(--paper); break-inside: avoid; }
.sw-chip { height: 84px; display: flex; align-items: flex-end; padding: 10px 12px; font-size: 20px; font-weight: 700; border-bottom: 1px solid var(--line); }
.sw-body { padding: 10px 12px; display: grid; gap: 2px; font-size: 12.5px; color: var(--muted); }
.sw-body strong { color: var(--ink); font-size: 13.5px; }
.sw-body code { justify-self: start; }
.sw-note { color: var(--ink); }
.lg-grid { grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); }
.lg { margin: 0; break-inside: avoid; }
.lg-tile { height: 150px; border: 1px solid var(--line); border-radius: 12px; display: flex; align-items: center; justify-content: center; padding: 18px; overflow: hidden; }
.lg-tile img { max-width: 78%; max-height: 100%; height: auto; }
.lg figcaption { font-size: 12.5px; color: var(--muted); margin-top: 6px; }
.lg-clear { outline: 1px dashed #1c70d4; outline-offset: 0; padding: 14px; display: flex; }
.lg-clear img { max-width: 100%; }
.lg-dont-stretch { transform: scaleX(1.45); }
.lg-dont-rotate { transform: rotate(-14deg); }
.lg-dont-recolour { filter: hue-rotate(110deg) saturate(1.6); }
.lg-dont-shadow { filter: drop-shadow(0 0 10px #ff1619) drop-shadow(4px 6px 4px rgba(0,0,0,0.6)); }
.ty-list { display: grid; gap: 0; margin: 12px 0 20px; border: 1px solid var(--line); border-radius: 12px; overflow: hidden; max-width: none !important; }
.ty { display: grid; grid-template-columns: 170px minmax(0, 1fr); gap: 16px; align-items: center; padding: 14px 16px; border-bottom: 1px solid var(--line); break-inside: avoid; }
.ty:last-child { border-bottom: 0; }
.ty-meta { display: grid; gap: 2px; font-size: 12px; color: var(--muted); }
.ty-meta strong { color: var(--ink); font-size: 13px; }
.ty-sample { line-height: 1.15; color: var(--ink); overflow-wrap: anywhere; }
/* CarVolf branding: wordmark on screen, a cover page in print. Logo files come from public/brand unchanged. */
.logo-light { display: none; }
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) .logo-dark { display: none; } :root:not([data-theme="light"]) .logo-light { display: block; } }
:root[data-theme="dark"] .logo-dark { display: none; }
:root[data-theme="dark"] .logo-light { display: block; }
nav.toc .brand img { width: 128px; height: auto; margin: 0 0 4px 10px; }
.doc-brand { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin: 0 0 28px; padding-bottom: 16px; border-bottom: 3px solid var(--accent); max-width: none !important; }
.doc-brand img { width: 136px; height: auto; }
.doc-brand span { font-size: 12px; color: var(--muted); }
.cover { display: none; flex-direction: column; height: 255mm; break-after: page; page-break-after: always; }
.cover-band { background: #202020; border-radius: 16px; padding: 18mm 14mm; }
.cover-band img { width: 62mm; height: auto; display: block; }
.cover-body { flex: 1; display: flex; flex-direction: column; justify-content: center; padding: 0 4mm; }
.cover-kicker { font-size: 10pt; font-weight: 500; letter-spacing: 0.3em; text-transform: uppercase; color: #1c70d4; margin: 0 0 6mm; }
.cover-title { font-size: 30pt; line-height: 1.15; font-weight: 700; letter-spacing: -0.01em; color: #09090b; margin: 0 0 6mm; border: 0; padding: 0; }
.cover-meta { font-size: 11pt; color: #71717a; margin: 0; }
.cover-rule { height: 4px; width: 24mm; background: #ff1619; margin: 10mm 0 0; }
.cover-foot { display: flex; justify-content: space-between; font-size: 9pt; color: #71717a; border-top: 1px solid #c3cbd6; padding: 5mm 4mm 0; }
@media print { .doc-brand { display: none; } .cover { display: flex; } }
`;

const BRAND_DIR = path.join(ROOT, "public", "brand");
const logoUri = (file) => `data:image/svg+xml;base64,${readFileSync(path.join(BRAND_DIR, file)).toString("base64")}`;
const LOGO = { dark: logoUri("carvolf-logo.svg"), light: logoUri("carvolf-logo-white.svg") };
const logoPair = `<img class="logo-dark" src="${LOGO.dark}" alt="CarVolf" /><img class="logo-light" src="${LOGO.light}" alt="" aria-hidden="true" />`;

/** Version and date from the document's metadata table (| Version | … |, | Date | … |). */
function docMeta(md) {
  const row = (name) => new RegExp(`^\\|\\s*${name}\\s*\\|\\s*(.+?)\\s*\\|\\s*$`, "m").exec(md)?.[1] ?? "";
  return { version: row("Version"), date: row("Date"), number: row("Document") };
}

function cover(docTitle, meta) {
  const [kicker, ...rest] = docTitle.includes(":") ? docTitle.split(":") : ["CarVolf", docTitle];
  const title = rest.join(":").trim() || docTitle;
  const metaLine = [meta.number, meta.version && `Version ${meta.version}`, meta.date].filter(Boolean).map(inline).join(" · ");
  return `<section class="cover" aria-hidden="true"><div class="cover-band"><img src="${LOGO.light}" alt="" /></div><div class="cover-body"><p class="cover-kicker">${esc(kicker.trim())}</p><p class="cover-title">${inline(title)}</p><p class="cover-meta">${metaLine}</p><div class="cover-rule"></div></div><div class="cover-foot"><span>carvolf.com</span><span>Confidential. For the intended recipients only.</span></div></section>`;
}

/*
 * Draws ```mermaid blocks. Pinned version; theme follows the reader's light/dark setting (the PDF is
 * printed in light). Sets <html data-diagrams="done|failed"> so the PDF step knows when to print.
 */
const MERMAID = `<script type="module">
const root = document.documentElement;
try {
  const { default: mermaid } = await import("https://cdn.jsdelivr.net/npm/mermaid@11.4.1/dist/mermaid.esm.min.mjs");
  const dark = matchMedia("(prefers-color-scheme: dark)").matches;
  mermaid.initialize({ startOnLoad: false, securityLevel: "strict", theme: dark ? "dark" : "neutral", fontFamily: "SJ Pro, Google Sans Flex, system-ui, sans-serif", flowchart: { htmlLabels: true } });
  await mermaid.run({ querySelector: "pre.mermaid" });
  root.dataset.diagrams = "done";
} catch (err) {
  console.error("Diagrams not drawn:", err);
  root.dataset.diagrams = "failed";
}
</script>`;

const SJ_WEIGHTS = { Light: 300, Regular: 400, Medium: 500, SemiBold: 600, Bold: 700 };
/** SJ Pro (the brand typeface) from src/app/fonts, linked relative to the exported page. */
const sjFontFaces = (fontDir) =>
  `<style>${Object.entries(SJ_WEIGHTS).map(([n, w]) => `@font-face{font-family:"SJ Pro";src:url("${fontDir}/SJPro-${n}.otf") format("opentype");font-weight:${w};font-style:normal;font-display:block}`).join("")}</style>`;

function page({ toc, body, title: rawTitle }, { fragment, docTitle, source, meta = {}, fontDir = "" }) {
  const nav = `<nav class="toc" aria-label="Contents"><div class="brand">${logoPair}</div><ol>${toc.map((t) => `<li><a href="#${t.id}">${esc(t.text)}</a></li>`).join("")}</ol></nav>`;
  const legend = `<div class="legend" aria-label="Status labels"><span>Status:</span><span class="tag tag-ok">Available</span><span class="tag tag-plan">Planned</span><span class="tag tag-warn">Partial</span><span class="tag tag-opp">Opportunity</span><span class="tag tag-confirm">Confirm</span></div>`;
  const firstH1 = body.indexOf("</h1>");
  const withLegend = firstH1 >= 0 ? body.slice(0, firstH1 + 5) + legend + body.slice(firstH1 + 5) : legend + body;
  const brand = `<div class="doc-brand">${logoPair}<span>${[meta.number, meta.date].filter(Boolean).map(inline).join(" · ")}</span></div>`;
  const main = `<div class="wrap">${nav}<article>${cover(rawTitle || docTitle, meta)}${brand}${withLegend}<p class="foot">Source: ${esc(source)}. Exported from the Markdown in this repository; edit the Markdown, then run <code>node scripts/docs-export.mjs</code>.</p></article></div>`;
  const fonts = `<link rel="preconnect" href="https://fonts.googleapis.com" /><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Google+Sans+Flex:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&family=Geist+Mono:wght@400;500&display=swap" />${sjFontFaces(fontDir)}`;
  const diagrams = body.includes('class="diagram mermaid"') ? MERMAID : "";
  if (fragment) {
    return `<title>${esc(docTitle)}</title>\n<meta name="claude:viewport-fit-sides" content="cover">\n${fonts}\n<style>${CSS}</style>\n${main}\n${diagrams}\n`;
  }
  return `<!doctype html>\n<html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" /><title>${esc(docTitle)}</title>${fonts}<style>${CSS}</style></head><body>${main}${diagrams}</body></html>\n`;
}

function docsToExport(args) {
  const files = args.filter((a) => a.endsWith(".md"));
  if (files.length) return files.map((f) => path.resolve(f));
  const docs = path.join(ROOT, "docs");
  return readdirSync(docs)
    .filter((d) => /^\d\d-/.test(d) && statSync(path.join(docs, d)).isDirectory())
    .flatMap((d) => readdirSync(path.join(docs, d)).filter((f) => f.endsWith(".md")).map((f) => path.join(docs, d, f)));
}

async function main() {
  const args = process.argv.slice(2);
  const fragIdx = args.indexOf("--fragment");
  const fragmentOut = fragIdx >= 0 ? args[fragIdx + 1] : null;
  const files = docsToExport(args.filter((_, i) => fragIdx < 0 || (i !== fragIdx && i !== fragIdx + 1)));
  const { chromium } = fragmentOut ? { chromium: null } : await import("@playwright/test");
  const browser = chromium ? await chromium.launch() : null;
  for (const file of files) {
    const md = readFileSync(file, "utf8");
    const parsed = mdToHtml(md);
    const docTitle = parsed.title.replace(/:\s*/, " ").trim() || path.basename(file, ".md");
    const source = path.relative(ROOT, file);
    if (fragmentOut) {
      writeFileSync(fragmentOut, page(parsed, { fragment: true, docTitle, source, meta: docMeta(md), fontDir: path.relative(path.dirname(path.resolve(fragmentOut)), path.join(ROOT, "src", "app", "fonts")).split(path.sep).join("/") }));
      console.log(`fragment → ${fragmentOut}`);
      continue;
    }
    const htmlPath = file.replace(/\.md$/, ".html");
    const pdfPath = file.replace(/\.md$/, ".pdf");
    writeFileSync(htmlPath, page(parsed, { fragment: false, docTitle, source, meta: docMeta(md), fontDir: path.relative(path.dirname(file), path.join(ROOT, "src", "app", "fonts")).split(path.sep).join("/") }));
    const tab = await browser.newPage();
    await tab.emulateMedia({ colorScheme: "light" });
    await tab.goto(`file://${htmlPath}`, { waitUntil: "networkidle" });
    await tab.evaluate(() => document.fonts.ready);
    if (parsed.body.includes('class="diagram mermaid"')) {
      const state = await tab
        .waitForFunction(() => document.documentElement.dataset.diagrams, null, { timeout: 30_000 })
        .then((h) => h.jsonValue())
        .catch(() => "timed out");
      if (state !== "done") console.warn(`  diagrams ${state} in ${path.relative(ROOT, file)}; the PDF shows their source`);
    }
    await tab.emulateMedia({ media: "print", colorScheme: "light" });
    await tab.pdf({
      path: pdfPath,
      format: "A4",
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: "<span></span>",
      footerTemplate: `<div style="font-size:8px;width:100%;padding:0 14mm;color:#71717a;display:flex;justify-content:space-between;font-family:'SJ Pro',system-ui,sans-serif"><span><b style="color:#1c70d4">CarVolf</b> · ${esc(docTitle.replace(/^CarVolf\s+/, ""))}</span><span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span></div>`,
      margin: { top: "16mm", bottom: "18mm", left: "14mm", right: "14mm" },
    });
    await tab.close();
    console.log(`${path.relative(ROOT, file)} → ${path.relative(ROOT, htmlPath)}, ${path.relative(ROOT, pdfPath)}`);
  }
  await browser?.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
