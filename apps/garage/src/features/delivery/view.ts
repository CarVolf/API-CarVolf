import "server-only";
import { deliveryStatus, jobStage } from "@bms-carvolf/core/config/status";
import { can } from "@bms-carvolf/authorization/access";
import { formatMobile } from "@bms-carvolf/core/lib/validation";
import type { GarageContext } from "@bms-carvolf/core/server/auth/session";
import type { BillInvoice, CurrentPass } from "./delivery-panels";
import { getDeliveryDetail, type DeliveryDetail } from "@bms-carvolf/core/features/delivery/queries";
import { billStateOf, MANUAL_CHECKS, type BillState } from "@bms-carvolf/core/features/delivery/schemas";

type Tag = { label: string; color: (typeof deliveryStatus)[keyof typeof deliveryStatus]["color"] | (typeof jobStage)[keyof typeof jobStage]["color"] };

/** Everything the delivery dialog and the delivery page show, with the rights already decided. */
export type DeliveryView = {
  job: {
    id: string;
    jobNumber: string;
    customer: { id: string; name: string; phone: string };
    vehicle: { make: string; model: string; registrationNo: string };
    odometerIn: number | null;
  };
  status: Tag;
  ready: boolean;
  delivered: { at: Date; method: "scan" | "otp" | null } | null;
  services: string[];
  engineer: string | null;
  completedAt: Date | null;
  invoice: BillInvoice | null;
  bill: BillState;
  payments: { id: string; receiptNumber: string; methodLabel: string; receivedAt: Date; amount: number }[];
  checklist: Record<string, boolean>;
  paymentCleared: boolean;
  qcPassed: boolean;
  checklistEditable: boolean;
  checklistLocked: string | null;
  current: CurrentPass | null;
  /** Why a gate pass can't be issued yet; null when it can. */
  blocker: string | null;
  can: { issueInvoice: boolean; recordPayment: boolean; payLater: boolean; seeInvoice: boolean; issuePass: boolean; verify: boolean; rwr: boolean; reopen: boolean };
  timeline: DeliveryDetail["timeline"];
  readyAt: Date | null;
};

export async function getDeliveryView(ctx: GarageContext, jobId: string): Promise<DeliveryView | null> {
  const data = await getDeliveryDetail(ctx, jobId);
  if (!data) return null;
  const { job, delivery, invoice, current } = data;

  const ready = job.stage === "ready_for_delivery";
  const isDelivered = delivery?.status === "delivered";
  const status = delivery?.status ?? "ready";
  const bill = billStateOf(invoice);
  const settled = bill === "paid" || bill === "pay_later";
  const checklist = delivery?.checklist ?? {};
  const missing = MANUAL_CHECKS.filter((c) => !checklist[c.key]);

  const blocker = !ready
    ? `${job.jobNumber} isn't ready for delivery.`
    : !invoice || invoice.status !== "issued"
      ? "Issue the invoice before the gate pass."
      : !settled
        ? "Record the payment or allow Pay Later before the gate pass."
        : missing.length
          ? `Tick the delivery checklist first: ${missing.map((c) => c.label.toLowerCase()).join(", ")}.`
          : null;

  return {
    job: {
      id: job.id,
      jobNumber: job.jobNumber,
      customer: { id: job.customer.id, name: job.customer.name, phone: formatMobile(job.customer.phone) },
      vehicle: { make: job.vehicle.make, model: job.vehicle.model, registrationNo: job.vehicle.registrationNo },
      odometerIn: job.odometerIn,
    },
    status: ready || isDelivered ? deliveryStatus[status] : jobStage[job.stage],
    ready,
    delivered: isDelivered && delivery?.deliveredAt ? { at: delivery.deliveredAt, method: current?.verifiedMethod ?? null } : null,
    services: data.services,
    engineer: data.workOrder?.engineer ?? null,
    completedAt: data.workOrder?.completedAt ?? data.readyAt,
    invoice: invoice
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
      : null,
    bill,
    payments: data.payments,
    checklist,
    paymentCleared: settled,
    qcPassed: ready || job.stage === "delivered",
    checklistEditable: ready && status === "ready" && can(ctx.access, "delivery", "edit"),
    checklistLocked: ready && status === "gate_pass_issued" ? "Locked once the gate pass is issued." : null,
    current,
    blocker,
    can: {
      issueInvoice: can(ctx.access, "invoices", "edit"),
      recordPayment: can(ctx.access, "payments", "create"),
      payLater: can(ctx.access, "payments", "edit"),
      seeInvoice: can(ctx.access, "invoices", "view"),
      issuePass: ready && can(ctx.access, "delivery", "create"),
      verify: can(ctx.access, "delivery", "edit"),
      rwr: can(ctx.access, "rwr", "create"),
      reopen: can(ctx.access, "job_sheets", "settings"),
    },
    timeline: data.timeline,
    readyAt: data.readyAt,
  };
}

/** The part the client workspace needs (the timeline stays on the server-rendered page). */
export function workspaceData({ timeline: _t, readyAt: _r, ...data }: DeliveryView): Omit<DeliveryView, "timeline" | "readyAt"> {
  void _t;
  void _r;
  return data;
}
