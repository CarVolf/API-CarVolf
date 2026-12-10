import { DocumentHeader, DocumentNotes, DocumentParties, DocumentScanToPay, DocumentSheet, DocumentSignatures, DocumentTotals, type DocumentIssuer } from "@/components/documents/document";
import { customerRows, vehicleRows } from "@/components/documents/party-rows";
import { formatRateBp } from "@bms-carvolf/core/features/settings/settings-schemas";
import { lineGross } from "@bms-carvolf/core/features/estimates/schemas";
import { formatDate, formatINR } from "@bms-carvolf/utils/format";
import { formatQty } from "@bms-carvolf/core/lib/quantity";
import type { InvoiceDetail } from "@bms-carvolf/core/features/invoices/queries";
import { invoiceLabel } from "@bms-carvolf/core/features/invoices/schemas";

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

  return (
    <DocumentSheet
      label={`${memo ? "Payment memo" : "Tax invoice"} ${label}`}
      signatures={
        <DocumentSignatures
          issuerName={issuer.legalName ?? issuer.name}
          pay={upi ? <DocumentScanToPay svg={upi.svg} amount={upi.amount} upiId={upi.upiId} /> : undefined}
        />
      }
    >
      <DocumentHeader
        issuer={issuer}
        title={memo ? "Payment Memo" : "Tax Invoice"}
        flag={flag}
      />
      <DocumentParties
          details={{ title: "Service Details", numberLabel: (memo ? "Memo No." : "Invoice No."), number: inv.number ?? "Draft", meta: [
          { label: "Date", value: formatDate(inv.issuedAt ?? inv.createdAt) },
          ...(inv.dueDate ? [{ label: "Due Date", value: formatDate(inv.dueDate) }] : []),
          ...(data.job ? [{ label: "Job ID", value: <span className="font-mono">{data.job.jobNumber}</span> }] : []),
          ...(withGst && data.placeOfSupply ? [{ label: "Place of Supply", value: `${data.placeOfSupply.name} (${data.placeOfSupply.gstCode})` }] : []),
        ] }}
        left={{
          label: "Customer Details",
          rows: customerRows({
            name: inv.customerName,
            phone: data.customer.phone,
            type: data.customer.type,
            gender: data.customer.gender,
            address,
            gstin: inv.customerGstin,
          }),
        }}
        right={
          data.vehicle
            ? { label: "Vehicle Details", rows: vehicleRows({ ...data.vehicle, odometerKm: data.job?.odometerIn ?? null }) }
            : { label: "Vehicle Details", lines: ["Counter sale"] }
        }
      />

      <section>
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
                <td className="num amount">{formatINR((withGst ? l.total : lineGross(l) - l.discount) / 100)}</td>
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
        extra={
          inv.status === "issued" && inv.amountPaid > 0
            ? [
                { label: "Paid", paise: inv.amountPaid },
                { label: "Balance Due", paise: balance, strong: true },
              ]
            : undefined
        }
        notes={
          memo || terms || inv.notes ? (
            <>
              {memo && <p>No GST is charged on this payment memo; it is not a tax invoice.</p>}
              {terms && <DocumentNotes title="Terms">{terms}</DocumentNotes>}
              {inv.notes && <DocumentNotes title="Notes">{inv.notes}</DocumentNotes>}
            </>
          ) : undefined
        }
      />

      {footerLine && <p className="muted text-center">{footerLine}</p>}
    </DocumentSheet>
  );
}
