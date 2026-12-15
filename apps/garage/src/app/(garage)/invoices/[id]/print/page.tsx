import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { DocumentStyles } from "@/components/documents/document";
import { PageHeader } from "@/components/layout/page-header";
import { PrintButton } from "@/components/layout/print-button";

import { InvoiceDocument } from "@/features/invoices/invoice-document";
import { getInvoice, invoicePrintContext } from "@bms-carvolf/core/features/invoices/queries";
import { invoiceLabel } from "@bms-carvolf/core/features/invoices/schemas";
import { upiQrFor } from "@bms-carvolf/core/features/invoices/upi";
import { requireModule } from "@bms-carvolf/core/server/auth/session";

export const metadata: Metadata = { title: "Print Invoice" };

type Props = { params: Promise<{ id: string }> };

export default async function PrintInvoicePage({ params }: Props) {
  await requireModule("invoices");
  const { id } = await params;
  const data = await getInvoice(id);
  if (!data) notFound();
  const { invoice: inv } = data;
  const print = await invoicePrintContext(inv.branchId);
  const upi = await upiQrFor(inv, print.upiId, print.issuer.legalName ?? print.issuer.name);
  const label = invoiceLabel(inv);
  const memo = inv.kind === "payment_memo";

  return (
    <>
      <DocumentStyles />
      <PageHeader back={`/invoices/${inv.id}`}
        title={`Print ${label}`}
        description="A4. Print or save as PDF."
        actions={
          <>
            <PrintButton label={memo ? "Print Payment Memo" : "Print Invoice"} />
          </>
        }
      />
      <InvoiceDocument data={data} issuer={print.issuer} terms={inv.terms ?? (print.settings.invoiceTerms || null)} footerLine={print.settings.footerLine || null} upi={upi} />
    </>
  );
}
