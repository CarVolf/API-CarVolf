import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { formatINR } from "@/lib/format";
import { amountInWords } from "@/lib/money";
import { formatMobile } from "@/lib/validation";

/*
 * Shared A4 document layout for every printed document (invoice, estimate, job card,
 * inspection, receipt, PO, gate pass, RWR report), drawn after the CarVolf document design:
 * letterhead with the CARS · PEOPLE · BETTER ROADS mark, a large title with the
 * SERVICE | REPAIR | MAINTENANCE | CARE line, grey detail cards, a blue-headed table, a summary
 * card with the total in blue, Scan to Pay and signature, and the CarVolf footer.
 * Server components only. Always light, whatever the app theme; only the .cv-doc article prints.
 * Use: <DocumentStyles/> once per page, then <DocumentSheet> with the parts below.
 */

const C = {
  ink: "#202020",
  label: "#5C6B82",
  sub: "#435269",
  card: "#F6F8F9",
  line: "#E6E6E6",
  blue: "#1C70D4",
  head: "#1559AB",
  navy: "#081A3C",
  deep: "#0759BD",
  red: "#FE1423",
};

const DOCUMENT_CSS = `
@page { size: A4 portrait; margin: 10mm; }
@media print {
  body * { visibility: hidden !important; }
  .cv-doc, .cv-doc * { visibility: visible !important; }
  /* A4 with 10mm margins on every page: the 190mm content width matches the on-screen sheet exactly. */
  .cv-doc { position: absolute; left: 0; top: 0; width: 190mm !important; min-height: 0 !important; margin: 0; padding: 0 !important; border: 0 !important; border-radius: 0 !important; box-shadow: none !important; }
  .cv-doc .avoid-break { break-inside: avoid; }
}
.cv-doc { background: #fff; color: ${C.ink}; -webkit-print-color-adjust: exact; print-color-adjust: exact; font-size: 11px; line-height: 1.4; display: flex; flex-direction: column; gap: 8px; }
.cv-doc .muted { color: ${C.label}; }
/* Spacing between sections comes from the sheet's gap only, so documents stay on one A4 page. */
.cv-doc > * { margin-top: 0 !important; margin-bottom: 0 !important; }
.cv-doc .rule { border-color: ${C.line}; border-style: solid; }
.cv-doc .label { color: ${C.label}; font-size: 11px; font-weight: 500; letter-spacing: 0.04em; text-transform: uppercase; }
.cv-doc .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
.cv-doc .blank { display: inline-block; min-width: 72px; border-bottom: 0.6px solid #999; height: 14px; }
/* Tables: blue header, alternating rows, 0.6px lines, 12px outer corners. */
.cv-doc table { width: 100%; border-collapse: separate; border-spacing: 0; border: 0.6px solid ${C.line}; border-radius: 12px; overflow: hidden; }
.cv-doc thead th { background: ${C.head}; color: #fff; text-align: left; font-weight: 500; font-size: 11px; padding: 7px 8px; white-space: nowrap; }
.cv-doc thead th.num { text-align: right; }
.cv-doc tbody td { padding: 5px 8px; border-top: 0.6px solid ${C.line}; vertical-align: top; }
.cv-doc tbody tr:nth-child(even) td { background: ${C.card}; }
.cv-doc tfoot td { padding: 8px; border-top: 0.6px solid ${C.line}; font-weight: 600; }
`;

export function DocumentStyles() {
  return <style>{DOCUMENT_CSS}</style>;
}

/** The A4 sheet (210 × 297 mm, 10 mm margins, on screen and in print). The CarVolf footer (promises, tagline, thank-you) closes every document. */
export function DocumentSheet({ children, label, footer = true }: { children: ReactNode; label: string; footer?: boolean }) {
  return (
    // Focusable so keyboard users can scroll the A4 sheet on narrow screens.
    <div tabIndex={0} role="region" aria-label={`${label}, scrollable`} className="relative overflow-x-auto rounded-xl bg-muted p-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <article aria-label={label} data-print-document className="cv-doc mx-auto box-border w-[210mm] min-h-[297mm] shrink-0 border border-border p-[10mm] shadow-sm" style={{ fontFamily: "var(--font-sj-pro), system-ui, sans-serif" }}>
        {children}
        {footer && <DocumentFooter />}
      </article>
    </div>
  );
}

export type DocumentIssuer = {
  name: string;
  legalName?: string | null;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  website?: string | null;
  gstin?: string | null;
};

const Bar = ({ w = 1.5, h = 12 }: { w?: number; h?: number }) => <span aria-hidden style={{ width: w, height: h, background: C.red, display: "inline-block", flexShrink: 0 }} />;

/**
 * Letterhead, then the document title with its number, date and status beside it.
 * `tag` is the line under the title (default SERVICE | REPAIR | MAINTENANCE | CARE).
 */
export function DocumentHeader({
  issuer,
  title,
  number,
  meta,
  flag,
  tag = "SERVICE | REPAIR | MAINTENANCE | CARE",
}: {
  issuer: DocumentIssuer;
  title: string;
  /** Shown beside the title only when the document has no Service Details card (pass it to DocumentParties instead). */
  number?: string;
  meta?: { label: string; value: ReactNode }[];
  /** e.g. "Draft", "Cancelled", "Version 2". */
  flag?: string | null;
  tag?: string | null;
}) {
  const contacts = [issuer.phone ? formatMobile(issuer.phone) : null, issuer.email, issuer.website?.replace(/^https?:\/\//, "")].filter(Boolean) as string[];
  const big = title.toUpperCase();
  const size = big.length > 22 ? 28 : big.length > 14 ? 34 : 40;
  return (
    <header className="flex flex-col gap-2.5">
      <div className="flex items-center gap-5">
        <Logo variant="dark" className="w-[170px] shrink-0" />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span style={{ fontSize: 20, fontWeight: 600, lineHeight: "26px" }}>{issuer.legalName ?? issuer.name}</span>
          {issuer.address && <span style={{ fontSize: 11, color: C.sub }}>{issuer.address}</span>}
          <div style={{ height: 8, display: "flex", alignItems: "center" }}>
            <div style={{ height: 0.6, width: "100%", background: C.line }} />
          </div>
          <div className="flex flex-wrap items-center" style={{ gap: "4px 10px", fontSize: 11 }}>
            {contacts.map((c, i) => (
              <span key={c} className="flex items-center" style={{ gap: 10, whiteSpace: "nowrap" }}>
                {i > 0 && <Bar />}
                {c}
              </span>
            ))}
            {issuer.gstin && (
              <span className="flex items-center" style={{ gap: 10, whiteSpace: "nowrap" }}>
                {contacts.length > 0 && <Bar />}
                GSTIN <span className="font-mono">{issuer.gstin}</span>
              </span>
            )}
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-start" style={{ gap: 6, fontSize: 11, letterSpacing: "0.35em" }}>
          <span style={{ color: C.blue }}>CARS</span>
          <span style={{ color: C.blue }}>PEOPLE</span>
          <span style={{ whiteSpace: "nowrap" }}>BETTER ROADS</span>
          <span aria-hidden style={{ width: 52, height: 3, borderRadius: 6, background: C.red }} />
        </div>
      </div>

      <div className="flex items-end justify-between gap-6">
        <div className="flex min-w-0 flex-col gap-2">
          <span style={{ fontSize: size, fontWeight: 700, lineHeight: 1, whiteSpace: "nowrap" }}>{big}</span>
          {tag && (
            <div className="flex flex-wrap items-center" style={{ gap: 10, fontSize: 11, fontWeight: 500, letterSpacing: "0.3em", lineHeight: "18px" }}>
              {tag
                .split("|")
                .map((t) => t.trim())
                .filter(Boolean)
                .map((t, i) => (
                  <span key={t} className="flex items-center" style={{ gap: 10, whiteSpace: "nowrap" }}>
                    {i > 0 && <Bar w={2} h={14} />}
                    {t}
                  </span>
                ))}
            </div>
          )}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          {number && (
            <span className="font-mono" style={{ fontSize: 15, fontWeight: 600 }}>
              {number}
            </span>
          )}
          {flag && (
            <span style={{ fontSize: 11, fontWeight: 600, color: "#B02E2A", background: "#FBEAE9", borderRadius: 6, padding: "2px 8px" }}>{flag}</span>
          )}
          <dl className="grid grid-cols-[auto_auto] justify-end" style={{ columnGap: 12, rowGap: 2, fontSize: 11 }}>
            {(meta ?? []).map((m) => (
              <div key={m.label} className="contents">
                <dt style={{ color: C.label, textAlign: "right" }}>{m.label}</dt>
                <dd style={{ fontWeight: 500 }}>{m.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </header>
  );
}

/** A grey detail card: title, then label/value rows (or free lines). */
export function DocumentCard({
  title,
  rows,
  lines,
  children,
  labelWidth = 120,
}: {
  title: string;
  rows?: { label: string; value: ReactNode }[];
  lines?: ReactNode[];
  children?: ReactNode;
  labelWidth?: number;
}) {
  return (
    <div className="avoid-break flex flex-col" style={{ borderRadius: 14, background: C.card, padding: "10px 12px", gap: 3 }}>
      <span style={{ fontSize: 13, fontWeight: 500, lineHeight: "18px", marginBottom: 2 }}>{title}</span>
      {rows?.map((r) => (
        <div key={r.label} className="flex items-start" style={{ gap: 10, fontSize: 11, lineHeight: "16px" }}>
          <span style={{ width: labelWidth, flexShrink: 0, color: C.label }}>{r.label}</span>
          <span style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>{r.value ?? "—"}</span>
        </div>
      ))}
      {lines
        ?.filter(Boolean)
        .map((line, i) => (
          <p key={i} style={{ fontSize: 12, fontWeight: i === 0 ? 500 : 400 }}>
            {line}
          </p>
        ))}
      {children}
    </div>
  );
}

type Party = { label: string; lines?: ReactNode[]; rows?: { label: string; value: ReactNode }[] };

function PartyColumn({ p, labelWidth }: { p: Party; labelWidth: number }) {
  return (
    <div className="flex min-w-0 flex-col" style={{ gap: 3 }}>
      <span style={{ fontSize: 13, fontWeight: 500, lineHeight: "18px", marginBottom: 2 }}>{p.label}</span>
      {p.rows?.map((r) => (
        <div key={r.label} className="flex items-start" style={{ gap: 8, fontSize: 11, lineHeight: "16px" }}>
          <span style={{ width: labelWidth, flexShrink: 0, color: C.label }}>{r.label}</span>
          <span style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>{r.value ?? "—"}</span>
        </div>
      ))}
      {p.lines
        ?.filter(Boolean)
        .map((line, i) => (
          <p key={i} style={{ fontSize: 11, fontWeight: i === 0 ? 500 : 400 }}>
            {line}
          </p>
        ))}
    </div>
  );
}

/**
 * One grey card with the two parties side by side (customer / vehicle, supplier / deliver to),
 * and beside it a small Service Details card: the document's Job ID or number, and its dates.
 */
export function DocumentParties({
  left,
  right,
  details,
}: {
  left: Party;
  right: Party;
  details?: { title?: string; numberLabel?: string; number: string; meta: { label: string; value: ReactNode }[] };
}) {
  const card = { borderRadius: 14, background: C.card, padding: "10px 12px" } as const;
  return (
    <section className="grid avoid-break" style={{ gap: 10, gridTemplateColumns: details ? "minmax(0, 1fr) 190px" : "minmax(0, 1fr)" }}>
      <div className="grid" style={{ ...card, gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", columnGap: 16 }}>
        <PartyColumn p={left} labelWidth={72} />
        <div style={{ borderLeft: `0.6px solid ${C.line}`, paddingLeft: 16, minWidth: 0 }}>
          <PartyColumn p={right} labelWidth={84} />
        </div>
      </div>
      {details && (
        <div style={card}>
          <PartyColumn
            p={{
              label: details.title ?? "Service Details",
              rows: [{ label: details.numberLabel ?? "Number", value: <span className="font-mono">{details.number}</span> }, ...details.meta],
            }}
            labelWidth={64}
          />
        </div>
      )}
    </section>
  );
}

/** A section heading above a table ("Services", "Parts"), with an optional total on the right. */
export function DocumentSectionTitle({ children, total }: { children: ReactNode; total?: string }) {
  return (
    <div className="flex items-center justify-between" style={{ fontSize: 14, fontWeight: 600, marginBottom: 8 }}>
      <span>{children}</span>
      {total && <span className="num">{total}</span>}
    </div>
  );
}

export type DocumentTotalsInput = {
  subtotal: number;
  discount?: number;
  cgst: number;
  sgst: number;
  igst: number;
  roundOff: number;
  total: number;
};

type SummaryRow = { label: string; paise: number; total?: boolean; negative?: boolean };

/**
 * Notes and amount in words on the left; the summary card on the right with the total in
 * blue. `extra` rows (Paid, Balance Due) follow the total. Amounts in paise.
 */
export function DocumentTotals({
  totals,
  interState,
  withGst = true,
  totalLabel = "Total",
  extra,
  notes,
}: {
  totals: DocumentTotalsInput;
  interState: boolean;
  withGst?: boolean;
  totalLabel?: string;
  extra?: { label: string; paise: number; strong?: boolean }[];
  /** Left of the summary: terms, notes, instructions. */
  notes?: ReactNode;
}) {
  const rows: SummaryRow[] = [
    { label: "Subtotal", paise: totals.subtotal },
    ...(totals.discount ? [{ label: "Discount", paise: -totals.discount, negative: true }] : []),
    ...(withGst ? (interState ? [{ label: "IGST", paise: totals.igst }] : [{ label: "CGST", paise: totals.cgst }, { label: "SGST", paise: totals.sgst }]) : []),
    ...(totals.roundOff !== 0 ? [{ label: "Round Off", paise: totals.roundOff }] : []),
    { label: totalLabel, paise: totals.total, total: true },
  ];
  return (
    <section className="avoid-break grid items-start" style={{ gridTemplateColumns: "minmax(0, 1fr) 280px", gap: 10 }}>
      <div className="flex flex-col" style={{ gap: 10 }}>
        {notes && (
          <div className="flex flex-col" style={{ borderRadius: 14, background: C.card, padding: "10px 14px", gap: 6, fontSize: 11 }}>
            {notes}
          </div>
        )}
        {totals.total > 0 && (
          <div className="flex flex-col" style={{ borderRadius: 14, background: C.card, padding: "10px 14px", gap: 4 }}>
            <span style={{ fontSize: 13, fontWeight: 500 }}>Amount in Words</span>
            <span style={{ fontSize: 11 }}>{amountInWords(totals.total)}</span>
          </div>
        )}
      </div>
      <div className="flex flex-col overflow-hidden" style={{ borderRadius: 14, background: C.card, border: `0.6px solid ${C.line}` }}>
        <span style={{ fontSize: 13, fontWeight: 500, padding: "8px 12px" }}>Summary</span>
        {[...rows, ...(extra ?? []).map((e) => ({ label: e.label, paise: e.paise, strongExtra: e.strong }))].map((r) => {
          const total = "total" in r && r.total;
          const strong = "strongExtra" in r && r.strongExtra;
          return (
            <div
              key={r.label}
              className="flex items-center justify-between"
              style={{
                minHeight: total ? 36 : 26,
                padding: "0 12px",
                background: total ? C.blue : "#fff",
                color: total ? "#fff" : C.ink,
                borderTop: `0.6px solid ${total ? C.blue : C.line}`,
                fontSize: total ? 14 : 11,
                fontWeight: total || strong ? 600 : 400,
              }}
            >
              <span>{r.label}</span>
              <span className="num" style={{ color: !total && "negative" in r && r.negative ? "#D62839" : undefined }}>
                {formatINR(r.paise / 100)}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** Notes block for DocumentTotals `notes`: a heading and numbered or plain lines. */
export function DocumentNotes({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col" style={{ gap: 4 }}>
      <span style={{ fontSize: 14, fontWeight: 500 }}>{title}</span>
      <div className="whitespace-pre-line" style={{ fontSize: 12 }}>
        {children}
      </div>
    </div>
  );
}

function Sign({ label, org }: { label: string; org?: string }) {
  return (
    <div className="flex shrink-0 flex-col items-start" style={{ width: 170, gap: 4 }}>
      <div style={{ width: "100%", height: 28 }} />
      <div style={{ width: "100%", height: 1, background: C.deep }} />
      <span style={{ fontSize: 10, color: C.label }}>{label}</span>
      <span style={{ fontSize: 11, fontWeight: 600, color: C.navy, minHeight: 16 }}>{org ?? "\u00a0"}</span>
    </div>
  );
}

/** Scan to Pay (when given) on the left; signature lines on the right. */
export function DocumentSignatures({
  issuerName,
  customer = false,
  pay,
  signers,
}: {
  issuerName: string;
  customer?: boolean;
  pay?: ReactNode;
  /** Replace the default signature lines, e.g. Technician and Customer on a job card. */
  signers?: { label: string; name?: string | null }[];
}) {
  return (
    <footer className="avoid-break flex items-end" style={{ gap: 32 }}>
      {pay}
      <div className="flex-1" />
      {signers ? (
        signers.map((x) => <Sign key={x.label} label={x.label} org={x.name ?? undefined} />)
      ) : (
        <>
          {customer && <Sign label="Customer Signature" />}
          <Sign label="Authorized Signatory" org={issuerName} />
        </>
      )}
    </footer>
  );
}

/** Scan to Pay block for DocumentSignatures `pay`. */
export function DocumentScanToPay({ svg, amount, upiId }: { svg: string; amount: number; upiId: string }) {
  return (
    <div className="flex shrink-0 flex-col items-start" style={{ gap: 4 }}>
      <div className="[&>svg]:size-full" style={{ width: 80, height: 80 }} role="img" aria-label={`UPI QR code for ${formatINR(amount / 100)}`} dangerouslySetInnerHTML={{ __html: svg }} />
      <span style={{ fontSize: 11, fontWeight: 500, color: C.navy }}>Scan to Pay · {formatINR(amount / 100)}</span>
      <span className="font-mono" style={{ fontSize: 10, color: C.label }}>
        {upiId}
      </span>
    </div>
  );
}

/** CarVolf footer: promises strip, tagline, thank-you lettering. */
export function DocumentFooter() {
  return (
    <div className="avoid-break flex flex-col" style={{ gap: 6 }}>
      <div className="flex items-center" style={{ gap: 12, padding: "6px 8px", background: "#F8F8F8", fontSize: 11 }}>
        {["Genuine Parts", "Expert Technicians", "Quality Service", "Happy Customers"].map((p) => (
          <span key={p} style={{ flex: 1 }}>
            {p}
          </span>
        ))}
        <div className="flex shrink-0 flex-col items-end" style={{ gap: 4 }}>
          <span style={{ fontFamily: "Arial, Helvetica, sans-serif", fontWeight: 700, fontSize: 15, color: C.navy }}>Drive Confident.</span>
          <span aria-hidden style={{ width: 64, height: 3, background: C.red }} />
        </div>
      </div>
      <div className="flex items-end justify-between" style={{ gap: 32 }}>
        <div className="flex flex-col" style={{ gap: 2, padding: "0 8px" }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- print artwork, sized exactly */}
          <img src="/brand/thank-you-lettering.svg" alt="Thank you" style={{ width: 120, height: 40, objectFit: "contain", objectPosition: "left center" }} />
          <span style={{ fontSize: 10, letterSpacing: "4px", color: C.navy, whiteSpace: "nowrap" }}>FOR YOUR TRUST</span>
        </div>
        <div className="flex flex-col items-end" style={{ gap: 4 }}>
          <span style={{ fontSize: 11, letterSpacing: "0.35em", color: C.deep }}>MORE THAN</span>
          <span style={{ fontSize: 12, letterSpacing: "0.35em" }}>A GARAGE</span>
          <span aria-hidden style={{ width: 52, height: 3, borderRadius: 6, background: C.red }} />
        </div>
      </div>
    </div>
  );
}
