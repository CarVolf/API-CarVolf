import { Badge } from "@/components/ui/badge";
import { type InvoiceDisplay } from "./schemas";
import { invoiceTag } from "@/config/status";

/** Payment status (or Draft / Void), plus an Overdue tag when an issued invoice is past its due date. */
export function InvoiceStatusBadge({ status, overdue = false, payLater = false }: { status: InvoiceDisplay; overdue?: boolean; payLater?: boolean }) {
  const tag = invoiceTag[status];
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <Badge color={tag.color}>{tag.label}</Badge>
      {overdue && <Badge color={invoiceTag.overdue.color}>{invoiceTag.overdue.label}</Badge>}
      {payLater && !overdue && status !== "paid" && <Badge color={invoiceTag.pay_later.color}>{invoiceTag.pay_later.label}</Badge>}
    </span>
  );
}
