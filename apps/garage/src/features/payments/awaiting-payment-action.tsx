"use client";

import { useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Presence } from "@/components/ui/presence";
import { issueInvoiceFromDelivery } from "@/features/delivery/actions";
import { useNextStep } from "@/features/jobs/use-next-step";
import { RecordPaymentDialog } from "./record-payment-dialog";
import type { AwaitingPaymentRow } from "./queries";
import type { PayableInvoice } from "./schemas";

/**
 * Issue Invoice or Record Payment on a Job Cards → Payments row, right here instead of on the
 * invoice page under Finance. Each finished step opens the next: issuing opens Record Payment,
 * and paying in full opens the vehicle in Ready to Deliver. Arriving with ?pay=<job id> (from QC)
 * opens Record Payment for that vehicle.
 */
export function AwaitingPaymentAction({
  row,
  can,
}: {
  row: AwaitingPaymentRow;
  can: { issueInvoice: boolean; recordPayment: boolean; payLater: boolean };
}) {
  const router = useRouter();
  const goNext = useNextStep();
  const [pending, startTransition] = useTransition();
  const searchParams = useSearchParams();
  const [payOpen, setPayOpen] = useState(() => searchParams.get("pay") === row.jobId);
  const inv = row.invoice;
  if (!inv) return null;

  if (inv.status === "draft") {
    if (!can.issueInvoice) return null;
    return (
      <Button
        size="sm"
        variant="outline"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const r = await issueInvoiceFromDelivery(row.jobId);
            if (!r.ok) {
              toast.error(r.message);
              return;
            }
            toast.success(r.message);
            if (can.recordPayment) setPayOpen(true);
            router.refresh();
          })
        }
      >
        Issue Invoice
      </Button>
    );
  }

  const balance = inv.total - inv.amountPaid;
  if (!can.recordPayment || !inv.number || balance <= 0) return null;
  const payable: PayableInvoice[] = [{ id: inv.id, number: inv.number, total: inv.total, amountPaid: inv.amountPaid, dueDate: inv.dueDate, payLater: inv.payLater }];
  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setPayOpen(true)}>
        Record Payment
      </Button>
      <Presence open={payOpen}>
        {(o) => (
          <RecordPaymentDialog
            open={o}
            onOpenChange={setPayOpen}
            customerId={row.customerId}
            customerName={row.customerName}
            invoices={payable}
            preselect={[inv.id]}
            canPayLater={can.payLater}
            onRecorded={() => void goNext({ jobId: row.jobId })}
          />
        )}
      </Presence>
    </>
  );
}
