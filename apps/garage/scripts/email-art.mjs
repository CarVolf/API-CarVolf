// Draws the email illustrations (public/email/*.png) from the SVGs below.
// Email apps can't show SVG (Gmail drops it), so each is written out as a 2x PNG.
// Run: node scripts/email-art.mjs   — then commit the PNGs. Colours match EMAIL_THEMES in
// src/server/email/layout.ts; change both together.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const THEMES = {
  blue: { accent: "#1C70D4", deep: "#0F3F7A", mid: "#BBD5F5", tint: "#EAF2FC" },
  green: { accent: "#15803D", deep: "#14532D", mid: "#BBE5C8", tint: "#E8F5EC" },
  amber: { accent: "#B45309", deep: "#78350F", mid: "#FAD9A8", tint: "#FEF3E2", pop: "#F59E0B" },
  teal: { accent: "#0F766E", deep: "#134E4A", mid: "#B5E3DC", tint: "#E6F4F1" },
  orange: { accent: "#C2410C", deep: "#7C2D12", mid: "#F9CDB4", tint: "#FDEEE6" },
};
const INK = "#1F2937";
const W = "#FFFFFF";
const LINE = "#E5E7EB";

const sparkle = (x, y, s, fill) =>
  `<path d="M${x} ${y - s}L${x + s * 0.3} ${y - s * 0.3}L${x + s} ${y}L${x + s * 0.3} ${y + s * 0.3}L${x} ${y + s}L${x - s * 0.3} ${y + s * 0.3}L${x - s} ${y}L${x - s * 0.3} ${y - s * 0.3}Z" fill="${fill}"/>`;
const ground = (c) => `<ellipse cx="200" cy="196" rx="150" ry="10" fill="${c.mid}" opacity=".7"/>`;
const backdrop = (c) => `<circle cx="200" cy="108" r="86" fill="${c.mid}" opacity=".55"/>`;
const badge = (cx, cy, r, c) =>
  `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${c.accent}" stroke="${W}" stroke-width="5"/><path d="M${cx - r * 0.42} ${cy + r * 0.02}L${cx - r * 0.1} ${cy + r * 0.34}L${cx + r * 0.45} ${cy - r * 0.3}" fill="none" stroke="${W}" stroke-width="${r * 0.2}" stroke-linecap="round" stroke-linejoin="round"/>`;
const lines = (x, y, widths, gap, fill) => widths.map((w, i) => `<rect x="${x}" y="${y + i * gap}" width="${w}" height="7" rx="3.5" fill="${fill}"/>`).join("");

/** A hatchback in side view, facing right. */
const car = (x, y, c, body = c.accent) => `<g transform="translate(${x} ${y})">
  <path d="M8 62 L14 40 Q18 30 30 28 L58 26 L82 6 Q88 2 98 2 L146 2 Q156 2 162 10 L178 30 Q196 32 202 40 L206 62 Q206 70 198 70 L16 70 Q8 70 8 62Z" fill="${body}"/>
  <path d="M90 12 Q92 9 98 9 L124 9 L124 30 L72 30Z" fill="${W}" opacity=".9"/>
  <path d="M132 9 L146 9 Q152 9 156 14 L170 30 L132 30Z" fill="${W}" opacity=".9"/>
  <rect x="192" y="40" width="10" height="6" rx="3" fill="${c.pop ?? "#FDE68A"}"/>
  <rect x="10" y="44" width="8" height="6" rx="3" fill="#FCA5A5"/>
  <rect x="120" y="40" width="14" height="4" rx="2" fill="${c.deep}" opacity=".5"/>
  <circle cx="54" cy="70" r="20" fill="${INK}"/><circle cx="54" cy="70" r="9" fill="${LINE}"/>
  <circle cx="160" cy="70" r="20" fill="${INK}"/><circle cx="160" cy="70" r="9" fill="${LINE}"/>
</g>`;

const ART = {
  invite: ["teal", (c) => `${backdrop(c)}${ground(c)}
    <rect x="120" y="86" width="160" height="104" rx="10" fill="${c.accent}"/>
    <rect x="138" y="40" width="124" height="110" rx="8" fill="${W}" stroke="${LINE}" stroke-width="2"/>
    <circle cx="200" cy="78" r="18" fill="${c.mid}"/><circle cx="200" cy="73" r="7" fill="${c.deep}"/><path d="M187 90 Q200 78 213 90Z" fill="${c.deep}"/>
    ${lines(162, 106, [76, 56], 14, LINE)}
    <path d="M120 96 L200 150 L280 96 L280 180 Q280 190 270 190 L130 190 Q120 190 120 180Z" fill="${c.accent}"/>
    <path d="M120 186 L184 138 M280 186 L216 138" stroke="${c.deep}" stroke-width="3" opacity=".35"/>
    ${sparkle(306, 58, 12, c.accent)}${sparkle(96, 72, 8, c.deep)}${sparkle(322, 120, 6, c.deep)}`],

  password: ["blue", (c) => `${backdrop(c)}${ground(c)}
    <path d="M168 96 V74 Q168 42 200 42 Q232 42 232 74 V96" fill="none" stroke="${INK}" stroke-width="14" stroke-linecap="round"/>
    <rect x="146" y="92" width="108" height="98" rx="14" fill="${c.accent}"/>
    <circle cx="200" cy="132" r="12" fill="${c.deep}"/><rect x="195" y="136" width="10" height="26" rx="5" fill="${c.deep}"/>
    <g transform="translate(250 126) rotate(-35)"><circle cx="0" cy="0" r="18" fill="none" stroke="${c.deep}" stroke-width="9"/><rect x="16" y="-5" width="54" height="10" rx="5" fill="${c.deep}"/><rect x="52" y="0" width="8" height="16" rx="3" fill="${c.deep}"/><rect x="64" y="0" width="6" height="12" rx="3" fill="${c.deep}"/></g>
    ${sparkle(112, 60, 11, c.accent)}${sparkle(300, 52, 8, c.deep)}${sparkle(98, 140, 6, c.deep)}`],

  update: ["blue", (c) => `${backdrop(c)}${ground(c)}
    <path d="M130 96 L210 60 V172 L130 136Z" fill="${c.accent}"/>
    <rect x="104" y="94" width="34" height="44" rx="8" fill="${c.deep}"/>
    <path d="M118 138 L130 178 Q132 184 138 184 L150 184 Q156 184 154 178 L144 138Z" fill="${INK}"/>
    <rect x="206" y="52" width="16" height="128" rx="8" fill="${c.deep}"/>
    <path d="M244 92 Q258 116 244 140" fill="none" stroke="${c.accent}" stroke-width="8" stroke-linecap="round"/>
    <path d="M266 76 Q290 116 266 156" fill="none" stroke="${c.accent}" stroke-width="8" stroke-linecap="round" opacity=".6"/>
    <path d="M288 60 Q320 116 288 172" fill="none" stroke="${c.accent}" stroke-width="8" stroke-linecap="round" opacity=".3"/>
    ${sparkle(98, 56, 10, c.accent)}${sparkle(312, 42, 7, c.deep)}${sparkle(84, 170, 6, c.deep)}`],

  approved: ["green", (c) => `${backdrop(c)}${ground(c)}
    <path d="M92 100 L200 46 L308 100 Z" fill="${c.deep}"/>
    <rect x="104" y="98" width="192" height="94" fill="${W}" stroke="${LINE}" stroke-width="2"/>
    <rect x="128" y="118" width="96" height="74" rx="4" fill="${c.mid}"/>
    ${[0, 1, 2, 3, 4].map((i) => `<rect x="128" y="${126 + i * 13}" width="96" height="4" fill="${c.accent}" opacity=".45"/>`).join("")}
    <rect x="240" y="118" width="40" height="30" rx="4" fill="${c.mid}"/>
    <rect x="152" y="70" width="96" height="18" rx="4" fill="${c.accent}"/>
    ${badge(292, 74, 30, c)}
    ${sparkle(86, 62, 9, c.accent)}${sparkle(330, 140, 7, c.deep)}`],

  offer: ["amber", (c) => `${backdrop(c)}${ground(c)}
    <g transform="rotate(-8 200 116)">
      <path d="M110 70 H290 Q298 70 298 78 V98 Q284 98 284 116 Q284 134 298 134 V154 Q298 162 290 162 H110 Q102 162 102 154 V134 Q116 134 116 116 Q116 98 102 98 V78 Q102 70 110 70Z" fill="${c.pop}"/>
      <path d="M236 76 V156" stroke="${c.deep}" stroke-width="3" stroke-dasharray="6 6" opacity=".5"/>
      <circle cx="156" cy="98" r="11" fill="none" stroke="${c.deep}" stroke-width="7"/>
      <circle cx="196" cy="136" r="11" fill="none" stroke="${c.deep}" stroke-width="7"/>
      <path d="M200 92 L152 142" stroke="${c.deep}" stroke-width="8" stroke-linecap="round"/>
      <circle cx="266" cy="116" r="12" fill="${c.deep}" opacity=".25"/>
    </g>
    <circle cx="318" cy="168" r="18" fill="${c.accent}"/><circle cx="318" cy="168" r="11" fill="none" stroke="${c.pop}" stroke-width="3"/>
    <circle cx="94" cy="166" r="14" fill="${c.accent}"/><circle cx="94" cy="166" r="8" fill="none" stroke="${c.pop}" stroke-width="3"/>
    ${sparkle(318, 54, 11, c.accent)}${sparkle(84, 60, 8, c.deep)}`],

  estimate: ["blue", (c) => `${backdrop(c)}${ground(c)}
    <rect x="132" y="40" width="136" height="152" rx="10" fill="${c.deep}"/>
    <rect x="144" y="54" width="112" height="130" rx="6" fill="${W}"/>
    <rect x="172" y="32" width="56" height="20" rx="6" fill="${c.accent}"/>
    ${[0, 1, 2].map((i) => `<rect x="158" y="${76 + i * 26}" width="14" height="14" rx="3" fill="${c.mid}"/><path d="M161 ${83 + i * 26} L165 ${87 + i * 26} L171 ${79 + i * 26}" fill="none" stroke="${c.accent}" stroke-width="3" stroke-linecap="round"/><rect x="180" y="${80 + i * 26}" width="${[60, 48, 54][i]}" height="7" rx="3.5" fill="${LINE}"/>`).join("")}
    <rect x="158" y="160" width="84" height="12" rx="6" fill="${c.accent}"/>
    <g transform="translate(266 124) rotate(30)"><rect x="0" y="0" width="14" height="74" rx="4" fill="${c.accent}"/><path d="M0 74 L7 90 L14 74Z" fill="${INK}"/><rect x="0" y="0" width="14" height="12" rx="4" fill="${c.deep}"/></g>
    ${sparkle(104, 66, 10, c.accent)}${sparkle(306, 56, 7, c.deep)}`],

  invoice: ["blue", (c) => `${backdrop(c)}${ground(c)}
    <path d="M140 36 H260 V184 L248 176 L236 184 L224 176 L212 184 L200 176 L188 184 L176 176 L164 184 L152 176 L140 184Z" fill="${W}" stroke="${LINE}" stroke-width="2"/>
    <rect x="140" y="36" width="120" height="30" fill="${c.accent}"/>
    ${lines(156, 82, [88, 64, 76], 18, LINE)}
    <rect x="156" y="140" width="88" height="2" fill="${LINE}"/>
    <rect x="200" y="150" width="44" height="10" rx="5" fill="${c.deep}"/>
    <circle cx="286" cy="150" r="26" fill="${c.accent}" stroke="${W}" stroke-width="5"/>
    <path d="M276 138 H296 M276 146 H296 M282 138 Q294 138 294 146 Q294 154 282 154 L296 166" fill="none" stroke="${W}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
    ${sparkle(110, 60, 10, c.accent)}${sparkle(300, 70, 7, c.deep)}`],

  receipt: ["green", (c) => `${backdrop(c)}${ground(c)}
    <path d="M140 36 H260 V184 L248 176 L236 184 L224 176 L212 184 L200 176 L188 184 L176 176 L164 184 L152 176 L140 184Z" fill="${W}" stroke="${LINE}" stroke-width="2"/>
    ${lines(156, 56, [70, 88, 60, 76], 18, LINE)}
    <rect x="156" y="136" width="88" height="2" fill="${LINE}"/>
    <rect x="196" y="148" width="48" height="10" rx="5" fill="${c.deep}"/>
    ${badge(272, 72, 28, c)}
    ${sparkle(108, 70, 10, c.accent)}${sparkle(306, 140, 7, c.deep)}`],

  checkin: ["orange", (c) => `${backdrop(c)}${ground(c)}
    ${car(70, 104, c)}
    <rect x="262" y="40" width="64" height="84" rx="8" fill="${c.deep}"/>
    <rect x="270" y="50" width="48" height="68" rx="4" fill="${W}"/>
    <rect x="282" y="34" width="24" height="12" rx="4" fill="${c.accent}"/>
    ${lines(278, 62, [32, 24, 30], 14, LINE)}
    <path d="M60 120 H40 M64 136 H30 M60 152 H44" stroke="${c.accent}" stroke-width="5" stroke-linecap="round" opacity=".5"/>
    ${sparkle(118, 54, 9, c.accent)}`],

  ready: ["green", (c) => `${backdrop(c)}${ground(c)}
    ${car(92, 104, c)}
    ${badge(296, 72, 30, c)}
    ${sparkle(104, 58, 11, c.accent)}${sparkle(150, 84, 6, c.deep)}${sparkle(84, 150, 7, c.deep)}`],

  rating: ["amber", (c) => {
    const star = (cx, cy, r, fill) => {
      const pts = Array.from({ length: 10 }, (_, i) => {
        const a = (Math.PI / 5) * i - Math.PI / 2;
        const rr = i % 2 ? r * 0.45 : r;
        return `${(cx + rr * Math.cos(a)).toFixed(1)},${(cy + rr * Math.sin(a)).toFixed(1)}`;
      }).join(" ");
      return `<polygon points="${pts}" fill="${fill}" stroke="${W}" stroke-width="4" stroke-linejoin="round"/>`;
    };
    return `${backdrop(c)}${ground(c)}${star(132, 124, 34, c.pop)}${star(268, 124, 34, c.pop)}${star(200, 100, 52, c.accent)}
      ${sparkle(96, 62, 10, c.accent)}${sparkle(310, 58, 8, c.deep)}${sparkle(200, 186, 6, c.deep)}`;
  }],
};

const out = path.join(process.cwd(), "public/email");
await mkdir(out, { recursive: true });
for (const [name, [theme, draw]] of Object.entries(ART)) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="220" viewBox="0 0 400 220">${draw(THEMES[theme])}</svg>`;
  await writeFile(path.join(out, `${name}.png`), await sharp(Buffer.from(svg), { density: 144 }).resize(800, 440).png({ compressionLevel: 9, palette: true }).toBuffer());
  console.log(`public/email/${name}.png (${theme})`);
}

// The brand stripe under each email's header (scripts/email-art/line.svg), cut into pieces so it
// can run the card's full width without changing shape: the tapered ends and the four blocks keep
// their size, and only the plain blue bars between them stretch. Drawn at 4x (the artboard is
// 163 × 8; emails show it 16 px tall); the layout puts the pieces side by side.
const line = await readFile(path.join(process.cwd(), "scripts/email-art/line.svg"));
const full = await sharp(line, { density: 1200 }).resize(652, 32, { fit: "fill" }).png().toBuffer();
const PIECES = {
  "line-left": { left: 0, width: 48 }, // left end, tapering down (artboard x 0–12)
  "line-bar": { left: 200, width: 4 }, // a slice of plain bar, stretched by the layout
  "line-blocks": { left: 386, width: 128 }, // the four blocks with their gaps (x 96.5–128.5)
  "line-right": { left: 600, width: 52 }, // right end (x 150–163)
};
for (const [name, area] of Object.entries(PIECES)) {
  await writeFile(path.join(out, `${name}.png`), await sharp(full).extract({ ...area, top: 0, height: 32 }).png({ compressionLevel: 9 }).toBuffer());
  console.log(`public/email/${name}.png (brand stripe piece)`);
}
