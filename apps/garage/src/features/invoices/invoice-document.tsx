import { DocumentHeader, DocumentParties, DocumentSheet, DocumentSignatures, DocumentTotals, type DocumentIssuer } from "@/components/documents/document";
import { formatRateBp } from "@/features/settings/settings-schemas";
import { lineGross } from "@/features/estimates/schemas";
import { formatDate, formatINR, formatKm } from "@/lib/format";
import { formatQty } from "@/lib/quantity";
import { formatMobile } from "@/lib/validation";
import type { InvoiceDetail } from "./queries";
import { invoiceLabel, taxBySlab } from "./schemas";

/*
 * The A4 Tax Invoice / Payment Memo, shared by the detail page and the print page. Server
 * component; amounts come from the stored invoice, never recomputed, so the document always
 * matches what was issued.
 */

export function InvoiceDocument({
  data,
  issuer,
  terms,
  footerLine,
  upi,
}: {
  data: InvoiceDetail;
  issuer: DocumentIssuer;
  terms: string | null;
  footerLine: string | null;
  /** Scan to Pay: the QR SVG for the exact balance and the UPI ID it pays. */
  upi: { svg: string; upiId: string; amount: number } | null;
}) {
  const { invoice: inv, lines } = data;
  const memo = inv.kind === "payment_memo";
  const withGst = !memo;
  const label = invoiceLabel(inv);
  const flag = inv.status === "draft" ? (memo ? "Draft, not a payment memo yet" : "Draft, not a tax invoice") : inv.status === "void" ? `Void${inv.voidReason ? `: ${inv.voidReason}` : ""}` : null;
  const balance = inv.total - inv.amountPaid;
  const address = inv.billingAddress ? [inv.billingAddress.line1, inv.billingAddress.line2, inv.billingAddress.pincode].filter(Boolean).join(", ") : null;
  const slabs = taxBySlab(lines);

  return (
    <DocumentSheet label={`${memo ? "Payment memo" : "Tax invoice"} ${label}`}>
      <DocumentHeader
        issuer={issuer}
        title={memo ? "Payment Memo" : "Tax Invoice"}
        number={inv.number ?? "Draft"}
        flag={flag}
        meta={[
          { label: "Date", value: formatDate(inv.issuedAt ?? inv.createdAt) },
          ...(inv.dueDate ? [{ label: "Due Date", value: formatDate(inv.dueDate) }] : []),
          ...(data.job ? [{ label: "Job ID", value: <span className="font-mono">{data.job.jobNumber}</span> }] : []),
          ...(withGst && data.placeOfSupply ? [{ label: "Place of Supply", value: `${data.placeOfSupply.name} (${data.placeOfSupply.gstCode})` }] : []),
        ]}
      />
      <DocumentParties
        left={{
          label: "Bill To",
          lines: [
            inv.customerName,
            address,
            data.customer.phone ? `Mobile ${formatMobile(data.customer.phone)}` : null,
            inv.customerGstin ? (
              <>
                GSTIN <span className="font-mono">{inv.customerGstin}</span>
              </>
            ) : null,
          ],
        }}
        right={{
          label: "Vehicle",
          lines: data.vehicle
            ? [
                data.vehicle.title,
                <span key="r" className="font-mono">
                  {data.vehicle.registrationNo}
                </span>,
                data.job?.odometerIn != null ? `Odometer ${formatKm(data.job.odometerIn)}` : null,
              ]
            : ["Counter sale"],
        }}
      />

      <section className="mt-6">
        <table>
          <thead>
            <tr>
              <th style={{ width: 28 }}>#</th>
              <th>Description</th>
              <th>HSN/SAC</th>
              <th className="num">Qty</th>
              <th className="num">Rate</th>
              <th className="num">Discount</th>
              {withGst && <th className="num">Taxable</th>}
              {withGst && <th className="num">GST</th>}
              <th className="num">Amount</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l, i) => (
              <tr key={l.id}>
                <td>{i + 1}</td>
                <td>
                  <div>{l.description}</div>
                  {l.partNumber && <div className="muted font-mono text-[11px]">{l.partNumber}</div>}
                </td>
                <td className="font-mono">{l.hsnSac ?? ""}</td>
                <td className="num">{formatQty(l.quantity, l.unit)}</td>
                <td className="num">{formatINR(l.unitPrice / 100)}</td>
                <td className="num">{l.discount ? formatINR(l.discount / 100) : "—"}</td>
                {withGst && <td className="num">{formatINR(l.taxableAmount / 100)}</td>}
                {withGst && <td className="num">{formatRateBp(l.taxRate)}</td>}
                <td className="num">{formatINR((withGst ? l.total : lineGross(l) - l.discount) / 100)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <DocumentTotals
        totals={{ subtotal: inv.subtotal, discount: inv.discount, cgst: inv.cgst, sgst: inv.sgst, igst: inv.igst, roundOff: inv.roundOff, total: inv.total }}
        interState={inv.isInterState}
        withGst={withGst}
        totalLabel={memo ? "Total" : "Invoice Total"}
      />
      {inv.status === "issued" && inv.amountPaid > 0 && (
        <section className="mt-2 flex justify-end">
          <dl className="grid w-72 grid-cols-[1fr_auto] gap-x-4 gap-y-1">
            <dt className="muted">Paid</dt>
            <dd className="num">{formatINR(inv.amountPaid / 100)}</dd>
            <dt className="font-semibold">Balance Due</dt>
            <dd className="num font-semibold">{formatINR(balance / 100)}</dd>
          </dl>
        </section>
      )}

      {withGst && slabs.some((s) => s.rate > 0) && (
        <section className="avoid-break mt-6">
          <p className="label">Tax Summary</p>
          <table className="mt-1">
            <thead>
              <tr>
                <th>GST Rate</th>
                <th className="num">Taxable Value</th>
                {inv.isInterState ? (
                  <th className="num">IGST</th>
                ) : (
                  <>
                    <th className="num">CGST</th>
                    <th className="num">SGST</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {slabs.map((s) => (
                <tr key={s.rate}>
                  <td>{formatRateBp(s.rate)}</td>
                  <td className="num">{formatINR(s.taxable / 100)}</td>
                  {inv.isInterState ? (
                    <td className="num">{formatINR(s.igst / 100)}</td>
                  ) : (
                    <>
                      <td className="num">{formatINR(s.cgst / 100)}</td>
                      <td className="num">{formatINR(s.sgst / 100)}</td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <section className="avoid-break rule mt-6 flex justify-between gap-6 border-t pt-4">
        <div className="min-w-0 flex-1">
          {memo && <p className="mb-2">No GST is charged on this payment memo; it is not a tax invoice.</p>}
          {terms && (
            <>
              <p className="font-semibold">Terms</p>
              <p className="whitespace-pre-line">{terms}</p>
            </>
          )}
          {inv.notes && (
            <>
              <p className={terms ? "mt-3 font-semibold" : "font-semibold"}>Notes</p>
              <p className="whitespace-pre-line">{inv.notes}</p>
            </>
          )}
        </div>
        {upi && (
          <div className="w-40 shrink-0 text-center">
            <p className="font-semibold">Scan to Pay</p>
            <div className="mx-auto mt-1 size-32 [&>svg]:size-full" role="img" aria-label={`UPI QR code for ${formatINR(upi.amount / 100)}`} dangerouslySetInnerHTML={{ __html: upi.svg }} />
            <p className="mt-1 num" style={{ textAlign: "center" }}>
              {formatINR(upi.amount / 100)}
            </p>
            <p className="muted font-mono text-[11px] break-all">{upi.upiId}</p>
          </div>
        )}
      </section>

      <DocumentSignatures issuerName={issuer.legalName ?? issuer.name} customer />
      {footerLine && <p className="muted mt-6 text-center">{footerLine}</p>}
    </DocumentSheet>
  );
}
