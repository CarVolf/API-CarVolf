import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { DocumentStyles } from "@/components/documents/document";
import { PageHeader } from "@/components/layout/page-header";
import { PrintButton } from "@/components/layout/print-button";
import { Button } from "@/components/ui/button";
import { InvoiceDocument } from "@/features/invoices/invoice-document";
import { getInvoice, invoicePrintContext } from "@/features/invoices/queries";
import { invoiceLabel } from "@/features/invoices/schemas";
import { upiQrFor } from "@/features/invoices/upi";
import { requireModule } from "@/server/auth/session";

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
      <PageHeader
        title={`Print ${label}`}
        description="A4. Use your browser's print dialog to print or save as PDF for the customer."
        actions={
          <>
            <Button variant="secondary" nativeButton={false} render={<Link href={`/invoices/${inv.id}`} />}>
              <ArrowLeft />
              Back to Invoice
            </Button>
            <PrintButton label={memo ? "Print Payment Memo" : "Print Invoice"} />
          </>
        }
      />
      <InvoiceDocument data={data} issuer={print.issuer} terms={inv.terms ?? (print.settings.invoiceTerms || null)} footerLine={print.settings.footerLine || null} upi={upi} />
    </>
  );
}
