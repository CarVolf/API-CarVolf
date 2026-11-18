import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { formatINR } from "@/lib/format";
import { amountInWords } from "@/lib/money";
import { formatMobile } from "@/lib/validation";

/*
 * Shared A4 document layout (docs/plan/screens.md §6.6). Server components only. A printed
 * document is always black on white, whatever the app theme, and only the .cv-doc article
 * prints. Use: <DocumentStyles/> once per page, then <DocumentSheet> with the parts below.
 */

const DOCUMENT_CSS = `
@page { size: A4; margin: 12mm; }
@media print {
  body * { visibility: hidden !important; }
  .cv-doc, .cv-doc * { visibility: visible !important; }
  .cv-doc { position: absolute; left: 0; top: 0; width: 100%; margin: 0; padding: 0 !important; border: 0 !important; border-radius: 0 !important; box-shadow: none !important; }
  .cv-doc .avoid-break { break-inside: avoid; }
}
.cv-doc { background: #fff; color: #111; -webkit-print-color-adjust: exact; print-color-adjust: exact; font-size: 12px; line-height: 1.45; }
.cv-doc .muted { color: #555; }
.cv-doc .rule { border-color: #cfcfcf; border-style: solid; border-width: 0; }
.cv-doc table { width: 100%; border-collapse: collapse; }
.cv-doc th { text-align: left; font-weight: 600; padding: 6px 8px; border-bottom: 1px solid #111; border-top: 1px solid #111; }
.cv-doc td { padding: 6px 8px; border-bottom: 1px solid #e2e2e2; vertical-align: top; }
.cv-doc .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
.cv-doc .blank { display: inline-block; min-width: 72px; border-bottom: 1px solid #999; height: 14px; }
.cv-doc .label { color: #555; font-size: 11px; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; }
`;

export function DocumentStyles() {
  return <style>{DOCUMENT_CSS}</style>;
}

export function DocumentSheet({ children, label }: { children: ReactNode; label: string }) {
  return (
    // Focusable so keyboard users can scroll the A4 sheet on narrow screens.
    <div tabIndex={0} role="region" aria-label={`${label}, scrollable`} className="relative overflow-x-auto rounded-card outline-none focus-visible:ring-2 focus-visible:ring-ui-border-interactive">
      <article aria-label={label} data-print-document className="cv-doc mx-auto w-[210mm] max-w-full min-w-[640px] rounded-card hairline border-ui-border-base p-[12mm]">
        {children}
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
  gstin?: string | null;
};

/** Garage block on the left, document title, number and meta on the right. */
export function DocumentHeader({
  issuer,
  title,
  number,
  meta,
  flag,
}: {
  issuer: DocumentIssuer;
  title: string;
  number: string;
  meta: { label: string; value: ReactNode }[];
  /** e.g. "Draft", "Cancelled", "Version 2". */
  flag?: string | null;
}) {
  return (
    <header className="flex items-start justify-between gap-6">
      <div className="min-w-0">
        <Logo variant="dark" className="w-36" />
        <p className="mt-3 text-[15px] font-semibold">{issuer.legalName ?? issuer.name}</p>
        {issuer.address && <p className="muted">{issuer.address}</p>}
        <p className="muted">{[issuer.phone ? `Phone ${formatMobile(issuer.phone)}` : null, issuer.email].filter(Boolean).join(" · ")}</p>
        {issuer.gstin && (
          <p>
            GSTIN <span className="font-mono">{issuer.gstin}</span>
          </p>
        )}
      </div>
      <div className="shrink-0 text-right">
        <p className="text-[20px] font-semibold">{title}</p>
        <p className="mt-1 font-mono text-[14px]">{number}</p>
        {flag && <p className="mt-1 font-semibold">{flag}</p>}
        <dl className="mt-2 grid grid-cols-[auto_auto] justify-end gap-x-3">
          {meta.map((m) => (
            <div key={m.label} className="contents">
              <dt className="muted">{m.label}</dt>
              <dd>{m.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </header>
  );
}

/** Two-column party block (customer / vehicle, supplier / deliver to). */
export function DocumentParties({ left, right }: { left: { label: string; lines: ReactNode[] }; right: { label: string; lines: ReactNode[] } }) {
  return (
    <section className="rule mt-6 grid grid-cols-2 gap-6 border-t pt-4">
      {[left, right].map((p) => (
        <div key={p.label}>
          <p className="label">{p.label}</p>
          {p.lines.filter(Boolean).map((line, i) => (
            <p key={i} className={i === 0 ? "mt-1 font-semibold" : undefined}>
              {line}
            </p>
          ))}
        </div>
      ))}
    </section>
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

/** Right-aligned totals with GST split and amount in words. Amounts in paise. */
export function DocumentTotals({ totals, interState, withGst = true, totalLabel = "Total" }: { totals: DocumentTotalsInput; interState: boolean; withGst?: boolean; totalLabel?: string }) {
  const row = (label: string, paise: number) => (
    <div key={label} className="contents">
      <dt className="muted">{label}</dt>
      <dd className="num">{formatINR(paise / 100)}</dd>
    </div>
  );
  return (
    <>
      <section className="avoid-break mt-4 flex justify-end">
        <dl className="grid w-72 grid-cols-[1fr_auto] gap-x-4 gap-y-1">
          {row("Subtotal", totals.subtotal)}
          {totals.discount ? row("Discount", -totals.discount) : null}
          {withGst && (interState ? row("IGST", totals.igst) : [row("CGST", totals.cgst), row("SGST", totals.sgst)])}
          {totals.roundOff !== 0 && row("Round Off", totals.roundOff)}
          <dt className="rule border-t pt-1 font-semibold">{totalLabel}</dt>
          <dd className="num rule border-t pt-1 font-semibold">{formatINR(totals.total / 100)}</dd>
        </dl>
      </section>
      {totals.total > 0 && <p className="mt-2 text-right muted">{amountInWords(totals.total)}</p>}
    </>
  );
}

/** Signature lines. Pass one or two parties ("Customer Signature", "For Garage"). */
export function DocumentSignatures({ issuerName, customer = false }: { issuerName: string; customer?: boolean }) {
  return (
    <footer className="avoid-break mt-16 flex justify-between gap-8">
      {customer ? (
        <div className="w-56 text-center">
          <p className="muted">&nbsp;</p>
          <div className="rule mt-12 border-t pt-1">Customer Signature</div>
        </div>
      ) : (
        <span />
      )}
      <div className="w-56 text-center">
        <p className="muted">For {issuerName}</p>
        <div className="rule mt-12 border-t pt-1">Authorised Signatory</div>
      </div>
    </footer>
  );
}
