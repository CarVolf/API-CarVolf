import { StatusBadge } from "@/components/carvolf/status-badge";
import { type InvoiceDisplay } from "@bms-carvolf/core/features/invoices/schemas";
import { invoiceTag } from "@bms-carvolf/core/config/status";

/** Payment status (or Draft / Void), plus an Overdue tag when an issued invoice is past its due date. */
export function InvoiceStatusBadge({ status, overdue = false, payLater = false }: { status: InvoiceDisplay; overdue?: boolean; payLater?: boolean }) {
  const tag = invoiceTag[status];
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <StatusBadge tone={tag.color}>{tag.label}</StatusBadge>
      {overdue && <StatusBadge tone={invoiceTag.overdue.color}>{invoiceTag.overdue.label}</StatusBadge>}
      {payLater && !overdue && status !== "paid" && <StatusBadge tone={invoiceTag.pay_later.color}>{invoiceTag.pay_later.label}</StatusBadge>}
    </span>
  );
}
