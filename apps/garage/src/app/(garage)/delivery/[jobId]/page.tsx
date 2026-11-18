import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ArrowLeft, Info } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { deliveryStatus, jobStage } from "@/config/status";
import { DeliveryActions } from "@/features/delivery/delivery-actions";
import { BillPanel, ChecklistPanel, GatePassPanel, VerifyPanel, type BillInvoice } from "@/features/delivery/delivery-panels";
import { getDeliveryDetail } from "@/features/delivery/queries";
import { billStateOf, MANUAL_CHECKS } from "@/features/delivery/schemas";
import { JobStrip } from "@/features/jobs/job-strip";
import { JobTimeline } from "@/features/jobs/job-timeline";
import { can } from "@/lib/access";
import { formatDateTime } from "@/lib/format";
import { formatMobile } from "@/lib/validation";
import { requireModule } from "@/server/auth/session";

export const metadata: Metadata = { title: "Vehicle Delivery" };

export default async function DeliveryDetailPage({ params }: PageProps<"/delivery/[jobId]">) {
  const ctx = await requireModule("delivery");
  const { jobId } = await params;
  await connection(); // OTP validity is relative to now
  const data = await getDeliveryDetail(ctx, jobId);
  if (!data) notFound();
  const { job, delivery, invoice, current } = data;

  const ready = job.stage === "ready_for_delivery";
  const delivered = delivery?.status === "delivered";
  const status = delivery?.status ?? "ready";
  const bill = billStateOf(invoice);
  const settled = bill === "paid" || bill === "pay_later";
  const qcPassed = ready || job.stage === "delivered";
  const checklist = delivery?.checklist ?? {};
  const missing = MANUAL_CHECKS.filter((c) => !checklist[c.key]);

  const blocker = !ready
    ? `${job.jobNumber} isn't ready for delivery.`
    : !invoice || invoice.status !== "issued"
      ? "Issue the invoice before the gate pass."
      : !settled
        ? "Record the payment or allow Pay Later before the gate pass."
        : missing.length
          ? `Tick the handover checklist first: ${missing.map((c) => c.label.toLowerCase()).join(", ")}.`
          : null;

  const billInvoice: BillInvoice | null = invoice
    ? {
        id: invoice.id,
        number: invoice.number,
        status: invoice.status,
        subtotal: invoice.subtotal,
        discount: invoice.discount,
        cgst: invoice.cgst,
        sgst: invoice.sgst,
        igst: invoice.igst,
        roundOff: invoice.roundOff,
        total: invoice.total,
        amountPaid: invoice.amountPaid,
        payLater: invoice.payLater,
        dueDate: invoice.dueDate,
      }
    : null;

  return (
    <>
      <PageHeader
        title={`Deliver ${job.vehicle.registrationNo}`}
        description={
          <span>
            {job.vehicle.make} {job.vehicle.model} · {job.customer.name}
            {data.workOrder && (
              <>
                {" · "}
                <span className="font-mono">{data.workOrder.number}</span>
              </>
            )}
          </span>
        }
        actions={
          <>
            <Button variant="transparent" nativeButton={false} render={<Link href="/delivery" />}>
              <ArrowLeft />
              All Deliveries
            </Button>
            {ready && (
              <DeliveryActions
                jobId={job.id}
                jobNumber={job.jobNumber}
                activePass={current && !current.verifiedAt ? current.number : null}
                invoiceIssued={invoice?.status === "issued" ? (invoice.number ?? "the invoice") : null}
                can={{ rwr: can(ctx.access, "rwr", "create"), reopen: can(ctx.access, "job_sheets", "settings") }}
              />
            )}
          </>
        }
      />

      <div className="mb-4 flex flex-col gap-3">
        <JobStrip job={job} />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 txt-compact-small text-ui-fg-subtle">
          {ready && status === "gate_pass_issued" && <Badge color={deliveryStatus[status].color}>{deliveryStatus[status].label}</Badge>}
          {data.readyAt && <span>Ready since {formatDateTime(data.readyAt)}</span>}
        </div>
        {!ready && !delivered && (
          <p className="flex items-center gap-2 rounded-inner bg-ui-bg-component px-3 py-2 txt-compact-small text-ui-fg-subtle">
            <Info className="size-4 text-ui-fg-icon" aria-hidden />
            {job.jobNumber} is {jobStage[job.stage].label.toLowerCase()}. Delivery opens when the vehicle passes QC.
          </p>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-4">
        <BillPanel
          jobId={job.id}
          invoice={billInvoice}
          bill={bill}
          customer={{ id: job.customer.id, name: job.customer.name }}
          canIssue={can(ctx.access, "invoices", "edit")}
          canRecord={can(ctx.access, "payments", "create")}
          canPayLater={can(ctx.access, "payments", "edit")}
          canSeeInvoice={can(ctx.access, "invoices", "view")}
          closed={!ready}
        />
        <ChecklistPanel
          jobId={job.id}
          checklist={checklist}
          paymentCleared={settled}
          qcPassed={qcPassed}
          editable={ready && status === "ready" && can(ctx.access, "delivery", "edit")}
          lockedReason={ready && status === "gate_pass_issued" ? "Locked while a gate pass is issued. Reopen the job sheet to change it." : null}
        />
        <GatePassPanel
          jobId={job.id}
          current={current}
          blocker={blocker}
          canIssue={ready && can(ctx.access, "delivery", "create")}
          defaults={{ receiverName: job.customer.name, receiverPhone: formatMobile(job.customer.phone) }}
          odometerIn={job.odometerIn}
        />
        <VerifyPanel
          current={current && !current.verifiedAt && ready ? { id: current.id, number: current.number, otpExpiresAt: current.otpExpiresAt, otpAttempts: current.otpAttempts } : null}
          delivered={delivered && delivery?.deliveredAt ? { at: delivery.deliveredAt, by: null, method: current?.verifiedMethod ?? null } : null}
          canVerify={can(ctx.access, "delivery", "edit")}
        />
      </div>

      <Card className="mt-4">
        <CardHeader>
          <CardTitle>Timeline</CardTitle>
        </CardHeader>
        <CardContent>
          <JobTimeline events={data.timeline} />
        </CardContent>
      </Card>
    </>
  );
}
