import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DocumentHeader, DocumentParties, DocumentSheet, DocumentSignatures, DocumentStyles } from "@/components/documents/document";
import { PageHeader } from "@/components/layout/page-header";
import { PrintButton } from "@/components/layout/print-button";
import { getReceipt } from "@bms-carvolf/core/features/payments/queries";
import { PAYMENT_METHODS } from "@bms-carvolf/core/features/payments/service";
import { formatDate, formatDateTime, formatINR } from "@bms-carvolf/utils/format";
import { amountInWords } from "@bms-carvolf/core/lib/money";
import { formatMobile } from "@bms-carvolf/core/lib/validation";
import { requireModule } from "@bms-carvolf/core/server/auth/session";

export const metadata: Metadata = { title: "Payment Receipt" };

type Props = { params: Promise<{ id: string }> };

/** Printable payment receipt (A4): number, amount in words, method, reference and the invoices it settled. */
export default async function ReceiptPage({ params }: Props) {
  await requireModule("payments");
  const { id } = await params;
  const r = await getReceipt(id);
  if (!r) notFound();
  const p = r.payment;
  const back = r.allocations.length === 1 ? { href: `/invoices/${r.allocations[0]!.invoiceId}`, label: "Back to Invoice" } : { href: "/payments", label: "Back to Payments" };
  const flag = p.status === "received" ? null : p.status === "bounced" ? "Bounced" : "Refunded";

  return (
    <>
      <DocumentStyles />
      <PageHeader back={back.href}
        title={`Receipt ${p.receiptNumber}`}
        description={`${formatINR(p.amount / 100)} from ${r.customerName} by ${PAYMENT_METHODS[p.method]}.`}
        actions={
          <>
            <PrintButton label="Print Receipt" />
          </>
        }
      />
      <DocumentSheet label={`Payment receipt ${p.receiptNumber}`} signatures={<DocumentSignatures issuerName={r.print.issuer.legalName ?? r.print.issuer.name} />}>
        <DocumentHeader
          issuer={r.print.issuer}
          title="Payment Receipt"
          flag={flag}
        />
        <DocumentParties
          details={{ title: "Receipt Details", numberLabel: "Receipt No.", number: p.receiptNumber, meta: [
            { label: "Date", value: formatDate(p.receivedAt) },
            { label: "Branch", value: r.branchName },
          ] }}
          left={{ label: "Received From", lines: [r.customerName, <span key="c" className="font-mono">{r.customerCode}</span>, `Mobile ${formatMobile(r.customerPhone)}`] }}
          right={{
            label: "Payment",
            lines: [
              PAYMENT_METHODS[p.method],
              p.reference ? (
                <>
                  Reference <span className="font-mono">{p.reference}</span>
                </>
              ) : null,
              `Received ${formatDateTime(p.receivedAt)}${r.receivedByName ? ` by ${r.receivedByName}` : ""}`,
            ],
          }}
        />

        <section className="rule mt-6 border-t pt-4">
          <p className="label">Amount Received</p>
          <p className="mt-1 text-[20px] font-semibold">{formatINR(p.amount / 100)}</p>
          <p className="muted">{amountInWords(p.amount)}</p>
        </section>

        <section className="avoid-break mt-6">
          <p className="label">Invoices Settled</p>
          <table className="mt-1">
            <thead>
              <tr>
                <th>Invoice No.</th>
                <th>Date</th>
                <th>Vehicle</th>
                <th className="num">Invoice Total</th>
                <th className="num">Paid Now</th>
                <th className="num">Balance</th>
              </tr>
            </thead>
            <tbody>
              {r.allocations.map((a) => (
                <tr key={a.invoiceId}>
                  <td className="font-mono">{a.number}</td>
                  <td>{a.issuedAt ? formatDate(a.issuedAt) : ""}</td>
                  <td className="font-mono">{a.registrationNo ?? ""}</td>
                  <td className="num">{formatINR(a.total / 100)}</td>
                  <td className="num">{formatINR(a.amount / 100)}</td>
                  <td className="num">{formatINR((a.total - a.amountPaid) / 100)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="muted mt-2">Balance is as of printing.</p>
        </section>
        {p.note && (
          <p className="mt-4">
            <span className="muted">Note: </span>
            {p.note}
          </p>
        )}

        {r.print.settings.footerLine && <p className="muted mt-6 text-center">{r.print.settings.footerLine}</p>}
      </DocumentSheet>
    </>
  );
}
