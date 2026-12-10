"use client";

import { useState } from "react";
import { IndianRupee } from "lucide-react";
import { Button } from "@bms-carvolf/ui/button";
import { RecordPaymentDialog } from "@/features/payments/record-payment-dialog";
import type { PayableInvoice } from "@bms-carvolf/core/features/payments/schemas";

/** Record Late Payment against the job's open invoices (the dialog refreshes the page on success). */
export function LatePaymentButton({
  customerId,
  customerName,
  invoices,
  canPayLater,
}: {
  customerId: string;
  customerName: string;
  invoices: PayableInvoice[];
  canPayLater: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <IndianRupee />
        Record Late Payment
      </Button>
      <RecordPaymentDialog open={open} onOpenChange={setOpen} customerId={customerId} customerName={customerName} invoices={invoices} canPayLater={canPayLater} />
    </>
  );
}
