import "server-only";
import { toCsv } from "../../lib/csv";
import { formatMobile } from "../../lib/validation";
import { formatDate } from "@bms-carvolf/utils/format";
import type { CompletedRow } from "./queries";
import { PAYMENT_STATES } from "./schemas";

const rupees = (paise: number) => (paise / 100).toFixed(2);

/** CSV of completed jobs. toCsv prefixes cells starting with = + - @ so spreadsheets don't run them. */
export function completedCsv(rows: CompletedRow[]): string {
  return toCsv(
    ["Job ID", "Completed", "Customer", "Mobile", "Vehicle", "Registration", "Technician", "Invoices", "Total", "Paid", "Balance", "Payment Status"],
    rows.map((r) => [
      r.jobNumber,
      formatDate(r.completedAt),
      r.customer,
      formatMobile(r.phone),
      r.vehicle,
      r.registrationNo,
      r.technician,
      r.invoiceNumbers,
      rupees(r.total),
      rupees(r.paid),
      rupees(r.balance),
      PAYMENT_STATES.find((s) => s.value === r.paymentState)!.label,
    ]),
  );
}
