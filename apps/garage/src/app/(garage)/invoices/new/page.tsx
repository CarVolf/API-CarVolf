import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { InvoiceForm } from "@/features/invoices/invoice-form";
import { invoiceFormOptions } from "@/features/invoices/queries";
import { blankLine } from "@/features/invoices/schemas";
import { getDocumentSettings } from "@/features/settings/settings-store";
import { can } from "@/lib/access";
import { requireModule } from "@/server/auth/session";

export const metadata: Metadata = { title: "Create Counter Sale" };

/** Counter sale: customer, optional vehicle, no job. Job invoices are drafted when QC passes. */
export default async function NewInvoicePage() {
  const ctx = await requireModule("invoices", "create");
  const [options, settings] = await Promise.all([invoiceFormOptions(ctx.branch.id), getDocumentSettings(ctx.garage.id)]);

  return (
    <>
      <PageHeader back="/invoices" title="Create Counter Sale" description={`Parts or services sold at ${ctx.branch.name} without a job card. The number is assigned when you issue it.`} />
      <InvoiceForm
        defaults={{
          customerId: "",
          vehicleId: "",
          jobInvoice: false,
          customerGstin: "",
          placeOfSupplyStateId: options.sellerStateId ?? "",
          withGst: true,
          lines: [blankLine("part")],
          dueDate: "",
          notes: "",
          terms: settings.invoiceTerms,
          intent: "draft",
        }}
        options={options}
        canIssue={can(ctx.access, "invoices", "edit")}
        canCreateCustomer={can(ctx.access, "customers", "create")}
        cancelHref="/invoices"
      />
    </>
  );
}
