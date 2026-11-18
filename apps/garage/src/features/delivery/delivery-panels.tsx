"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Check, CircleAlert, ExternalLink, FileCheck2, Printer, ScanLine, Wallet } from "lucide-react";
import { FormField } from "@/components/forms/form-field";
import { FormSelect } from "@/components/forms/fields";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Presence } from "@/components/ui/presence";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FUEL_LEVELS } from "@/config/checklists";
import { RecordPaymentDialog } from "@/features/payments/record-payment-dialog";
import type { PayableInvoice } from "@/features/payments/schemas";
import type { ActionResult } from "@/lib/action";
import { formatDate, formatDateTime, formatINR, formatKm } from "@/lib/format";
import { cn } from "@/lib/utils";
import { formatMobile } from "@/lib/validation";
import { issueGatePassAction, issueInvoiceFromDelivery, toggleHandoverCheck, verifyOtpAction } from "./actions";
import { GateResult } from "./gate-result";
import { FUEL_OPTIONS, gatePassSchema, ID_PROOF_LABELS, ID_PROOF_OPTIONS, MANUAL_CHECKS, MAX_OTP_ATTEMPTS, otpSchema, RELATION_LABELS, RELATION_OPTIONS, type BillState, type GatePassFormInput, type OtpInput } from "./schemas";
import type { GateOutcome } from "./service";
import { billState } from "@/config/status";


function useDeliveryAction() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  function run<T>(action: () => Promise<ActionResult<T>>, onDone?: (r: Extract<ActionResult<T>, { ok: true }>) => void) {
    startTransition(async () => {
      const r = await action();
      if (!r.ok) {
        toast.error(r.message);
        return;
      }
      if (r.message) toast.success(r.message);
      onDone?.(r);
      router.refresh();
    });
  }
  return { pending, run };
}

function Step({ n, title, done, action, children }: { n: number; title: string; done?: boolean; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <span
            className={cn(
              "flex size-6 shrink-0 items-center justify-center rounded-tag txt-compact-xsmall-plus",
              done ? "bg-ui-tag-green-bg text-ui-tag-green-text" : "bg-ui-bg-component text-ui-fg-subtle",
            )}
            aria-hidden
          >
            {done ? <Check className="size-3.5" /> : n}
          </span>
          {title}
          {done && <span className="sr-only">(done)</span>}
        </CardTitle>
        {action && <CardAction>{action}</CardAction>}
      </CardHeader>
      <CardContent className="flex flex-col gap-4">{children}</CardContent>
    </Card>
  );
}

// ---------- 1. Settle the bill ----------

export type BillInvoice = {
  id: string;
  number: string | null;
  status: "draft" | "issued" | "void";
  subtotal: number;
  discount: number;
  cgst: number;
  sgst: number;
  igst: number;
  roundOff: number;
  total: number;
  amountPaid: number;
  payLater: boolean;
  dueDate: string | null;
};

export function BillPanel({
  jobId,
  invoice,
  bill,
  customer,
  canIssue,
  canRecord,
  canPayLater,
  canSeeInvoice,
  closed,
}: {
  jobId: string;
  invoice: BillInvoice | null;
  bill: BillState;
  customer: { id: string; name: string };
  canIssue: boolean;
  canRecord: boolean;
  canPayLater: boolean;
  canSeeInvoice: boolean;
  closed: boolean;
}) {
  const { pending, run } = useDeliveryAction();
  const [payOpen, setPayOpen] = useState(false);
  const settled = bill === "paid" || bill === "pay_later";
  const balance = invoice ? invoice.total - invoice.amountPaid : 0;
  const tag = billState[bill];
  const payable: PayableInvoice[] =
    invoice && invoice.status === "issued" && invoice.number && balance > 0
      ? [{ id: invoice.id, number: invoice.number, total: invoice.total, amountPaid: invoice.amountPaid, dueDate: invoice.dueDate, payLater: invoice.payLater }]
      : [];
  const rows: [string, number][] = invoice
    ? ([
        ["Subtotal", invoice.subtotal],
        ["Discount", -invoice.discount],
        ["CGST", invoice.cgst],
        ["SGST", invoice.sgst],
        ["IGST", invoice.igst],
        ["Round Off", invoice.roundOff],
      ] as [string, number][]).filter(([label, v]) => v !== 0 || label === "Subtotal")
    : [];

  return (
    <Step n={1} title="Settle the Bill" done={settled} action={<Badge color={tag.color}>{tag.label}</Badge>}>
      {!invoice ? (
        <p className="txt-compact-small text-ui-fg-subtle">No invoice yet. A draft is created when the vehicle passes QC.</p>
      ) : (
        <>
          <dl className="flex flex-col gap-2 txt-compact-small">
            {rows.map(([label, v]) => (
              <div key={label} className="flex justify-between gap-4">
                <dt className="text-ui-fg-subtle">{label}</dt>
                <dd className="txt-numeric">{v < 0 ? `−${formatINR(-v / 100)}` : formatINR(v / 100)}</dd>
              </div>
            ))}
            <div className="flex justify-between gap-4 hairline-t border-ui-border-base pt-2 txt-compact-medium-plus">
              <dt>Total</dt>
              <dd className="txt-numeric">{formatINR(invoice.total / 100)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-ui-fg-subtle">Paid</dt>
              <dd className="txt-numeric">{formatINR(invoice.amountPaid / 100)}</dd>
            </div>
            <div className="flex justify-between gap-4 txt-compact-medium-plus">
              <dt>Balance</dt>
              <dd className={cn("txt-numeric", balance > 0 && !invoice.payLater && "text-ui-fg-error")}>{formatINR(Math.max(balance, 0) / 100)}</dd>
            </div>
          </dl>
          {invoice.payLater && balance > 0 && (
            <p className="rounded-inner bg-ui-bg-subtle px-3 py-2 txt-compact-small text-ui-fg-subtle">
              Pay Later{invoice.dueDate ? `: ${formatINR(balance / 100)} due by ${formatDate(invoice.dueDate)}` : ""}. The vehicle can go.
            </p>
          )}
          {invoice.status === "draft" && (
            <p className="txt-compact-small text-ui-fg-subtle">The invoice is a draft. Issue it to take payment.</p>
          )}
          {!closed && (
            <div className="flex flex-wrap gap-2">
              {invoice.status === "draft" && canIssue && (
                <Button disabled={pending} onClick={() => run(() => issueInvoiceFromDelivery(jobId))}>
                  <FileCheck2 />
                  Issue Invoice
                </Button>
              )}
              {payable.length > 0 && canRecord && (
                <Button variant={invoice.payLater ? "secondary" : "primary"} onClick={() => setPayOpen(true)}>
                  <Wallet />
                  {canPayLater && !invoice.payLater ? "Record Payment / Pay Later" : "Record Payment"}
                </Button>
              )}
            </div>
          )}
          {canSeeInvoice && (
            <Link href={`/invoices/${invoice.id}`} className="inline-flex items-center gap-1 txt-compact-small text-ui-fg-interactive hover:underline">
              {invoice.number ? `Open ${invoice.number}` : "Open draft invoice"}
              <ExternalLink className="size-3.5" aria-hidden />
            </Link>
          )}
          {payable.length > 0 && (
            <Presence open={payOpen}>
              {(o) => (
                <RecordPaymentDialog
                  open={o}
                  onOpenChange={setPayOpen}
                  customerId={customer.id}
                  customerName={customer.name}
                  invoices={payable}
                  preselect={[payable[0]!.id]}
                  canPayLater={canPayLater}
                />
              )}
            </Presence>
          )}
        </>
      )}
    </Step>
  );
}

// ---------- 2. Handover checklist ----------

export function ChecklistPanel({
  jobId,
  checklist,
  paymentCleared,
  qcPassed,
  editable,
  lockedReason,
}: {
  jobId: string;
  checklist: Record<string, boolean>;
  paymentCleared: boolean;
  qcPassed: boolean;
  editable: boolean;
  lockedReason?: string | null;
}) {
  const { pending, run } = useDeliveryAction();
  const done = MANUAL_CHECKS.filter((c) => checklist[c.key]).length + (paymentCleared ? 1 : 0) + (qcPassed ? 1 : 0);
  const total = MANUAL_CHECKS.length + 2;
  const auto: { label: string; ok: boolean; hint: string }[] = [
    { label: "Payment received or Pay Later", ok: paymentCleared, hint: paymentCleared ? "From the invoice" : "Settle the bill first" },
    { label: "QC passed", ok: qcPassed, hint: qcPassed ? "From the QC check" : "Waiting for QC" },
  ];
  return (
    <Step n={2} title="Handover Checklist" done={done === total} action={<span className="txt-compact-small txt-numeric text-ui-fg-subtle">{done}/{total}</span>}>
      <ul className="flex flex-col">
        {auto.map((a) => (
          <li key={a.label} className="flex min-h-12 items-center gap-3 hairline-b border-ui-border-base py-2">
            {a.ok ? <Check className="size-5 shrink-0 text-ui-tag-green-icon" aria-hidden /> : <CircleAlert className="size-5 shrink-0 text-ui-tag-orange-icon" aria-hidden />}
            <div className="min-w-0 flex-1">
              <p className="txt-compact-medium">{a.label}</p>
              <p className="txt-compact-xsmall text-ui-fg-muted">
                {a.ok ? "Done" : "Not yet"} · {a.hint}
              </p>
            </div>
          </li>
        ))}
        {MANUAL_CHECKS.map((c) => {
          const checked = !!checklist[c.key];
          const id = `check-${c.key}`;
          return (
            <li key={c.key} className="hairline-b border-ui-border-base last:border-0">
              <label htmlFor={id} className={cn("flex min-h-12 items-center gap-3 py-2", editable ? "cursor-pointer" : "cursor-default")}>
                <Checkbox
                  id={id}
                  checked={checked}
                  disabled={!editable || pending}
                  onCheckedChange={(v) => run(() => toggleHandoverCheck(jobId, c.key, !!v))}
                  className="size-5"
                />
                <span className="txt-compact-medium">{c.label}</span>
              </label>
            </li>
          );
        })}
      </ul>
      {lockedReason && <p className="txt-compact-small text-ui-fg-muted">{lockedReason}</p>}
    </Step>
  );
}

// ---------- 3. Gate pass ----------

export type CurrentPass = {
  id: string;
  number: string;
  receiverName: string;
  receiverPhone: string;
  relation: keyof typeof RELATION_LABELS;
  idProofType: keyof typeof ID_PROOF_LABELS;
  idProofLast4: string | null;
  odometerOut: number | null;
  fuelOut: keyof typeof FUEL_LEVELS | null;
  remarks: string | null;
  otpExpiresAt: Date;
  otpAttempts: number;
  verifiedAt: Date | null;
  verifiedMethod: "scan" | "otp" | null;
  createdAt: Date;
  issuedBy: string | null;
};

/** The OTP of a pass this desk user just issued. Lives only in this page's memory. */
type FreshOtp = { number: string; otp: string; otpExpiresAt: Date };

export function GatePassPanel({
  jobId,
  current,
  blocker,
  canIssue,
  defaults,
  odometerIn,
}: {
  jobId: string;
  current: CurrentPass | null;
  /** Why a pass can't be issued yet; null when it can. */
  blocker: string | null;
  canIssue: boolean;
  defaults: { receiverName: string; receiverPhone: string };
  odometerIn: number | null;
}) {
  const [reissue, setReissue] = useState(false);
  const [fresh, setFresh] = useState<FreshOtp | null>(null);
  const delivered = !!current?.verifiedAt;
  const shownOtp = fresh && current && fresh.number === current.number && !delivered ? fresh : null;
  const showForm = canIssue && !delivered && (!current || reissue);

  return (
    <Step n={3} title="Gate Pass" done={!!current}>
      {current && !reissue && (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="font-mono txt-compact-large-plus">{current.number}</p>
            <p className="txt-compact-xsmall text-ui-fg-muted">
              Issued {formatDateTime(current.createdAt)}
              {current.issuedBy ? ` by ${current.issuedBy}` : ""}
            </p>
          </div>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 txt-compact-small">
            <div>
              <dt className="txt-compact-xsmall text-ui-fg-muted">Receiver</dt>
              <dd>
                {current.receiverName} · {RELATION_LABELS[current.relation]}
              </dd>
            </div>
            <div>
              <dt className="txt-compact-xsmall text-ui-fg-muted">Phone</dt>
              <dd className="txt-numeric">{formatMobile(current.receiverPhone)}</dd>
            </div>
            <div>
              <dt className="txt-compact-xsmall text-ui-fg-muted">ID</dt>
              <dd>
                {ID_PROOF_LABELS[current.idProofType]}
                {current.idProofLast4 ? <> ending <span className="font-mono">{current.idProofLast4}</span></> : null}
              </dd>
            </div>
            <div>
              <dt className="txt-compact-xsmall text-ui-fg-muted">Odometer / Fuel Out</dt>
              <dd className="txt-numeric">
                {current.odometerOut != null ? formatKm(current.odometerOut) : "—"} · {current.fuelOut ? FUEL_LEVELS[current.fuelOut] : "—"}
              </dd>
            </div>
          </dl>
          {current.remarks && <p className="txt-compact-small text-ui-fg-subtle">{current.remarks}</p>}
          {shownOtp ? (
            <div className="flex flex-col gap-1 rounded-inner bg-ui-bg-subtle px-4 py-3">
              <p className="txt-compact-xsmall text-ui-fg-muted">Gate OTP</p>
              <p data-gate-otp className="font-mono h1-core tracking-[0.3em] text-ui-fg-base">
                {shownOtp.otp}
              </p>
              <p className="txt-compact-small text-ui-fg-subtle">
                Give this to {current.receiverName}; the gate asks for it. Valid until {formatDateTime(shownOtp.otpExpiresAt)}. It isn&apos;t shown again: if it&apos;s lost, issue a new gate pass.
              </p>
            </div>
          ) : (
            !delivered && (
              <p className="txt-compact-small text-ui-fg-subtle">
                OTP valid until {formatDateTime(current.otpExpiresAt)}. It was shown once when the pass was issued. If the receiver doesn&apos;t have it, scan the printed QR or issue a new gate pass.
              </p>
            )
          )}
          <div className="flex flex-wrap gap-2">
            <Button variant={delivered ? "secondary" : "primary"} nativeButton={false} render={<Link href={`/delivery/${jobId}/gate-pass`} />}>
              <Printer />
              Print Gate Pass
            </Button>
            {canIssue && !delivered && (
              <Button variant="secondary" onClick={() => setReissue(true)}>
                Issue New Gate Pass
              </Button>
            )}
          </div>
        </div>
      )}
      {!current && !showForm && <p className="txt-compact-small text-ui-fg-subtle">{blocker ?? "Not issued yet."}</p>}
      {showForm && (
        <>
          {reissue && current && (
            <p className="rounded-inner bg-ui-bg-subtle px-3 py-2 txt-compact-small text-ui-fg-subtle">
              Issuing a new pass cancels {current.number}; its QR and OTP stop working.
            </p>
          )}
          {blocker ? (
            <p className="flex items-start gap-2 txt-compact-small text-ui-fg-subtle">
              <CircleAlert className="mt-0.5 size-4 shrink-0 text-ui-tag-orange-icon" aria-hidden />
              {blocker}
            </p>
          ) : null}
          <GatePassForm
            jobId={jobId}
            disabled={!!blocker}
            defaults={defaults}
            odometerIn={odometerIn}
            onIssued={(otp) => {
              setFresh(otp);
              setReissue(false);
            }}
            onCancel={reissue ? () => setReissue(false) : undefined}
          />
        </>
      )}
    </Step>
  );
}

function GatePassForm({
  jobId,
  disabled,
  defaults,
  odometerIn,
  onIssued,
  onCancel,
}: {
  jobId: string;
  disabled: boolean;
  defaults: { receiverName: string; receiverPhone: string };
  odometerIn: number | null;
  onIssued: (otp: FreshOtp) => void;
  onCancel?: () => void;
}) {
  const { pending, run } = useDeliveryAction();
  const form = useForm<GatePassFormInput>({
    resolver: zodResolver(gatePassSchema, undefined, { raw: true }) as never,
    defaultValues: {
      receiverName: defaults.receiverName,
      receiverPhone: defaults.receiverPhone,
      relation: "owner",
      idProofLast4: "",
      odometerOut: odometerIn != null ? String(odometerIn) : "",
      remarks: "",
    },
  });
  const { control, register, handleSubmit, setError, formState } = form;
  const e = formState.errors;

  return (
    <form
      method="post"
      noValidate
      className="flex flex-col gap-4"
      onSubmit={handleSubmit((v) =>
        run(
          async () => {
            const r = await issueGatePassAction(jobId, v);
            if (!r.ok && r.fieldErrors) for (const [k, msgs] of Object.entries(r.fieldErrors)) setError(k as keyof GatePassFormInput, { message: msgs[0] });
            return r;
          },
          (r) => onIssued(r.data),
        ),
      )}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Receiver Name" required error={e.receiverName?.message}>
          {(p) => <Input {...p} {...register("receiverName")} autoComplete="off" />}
        </FormField>
        <FormField label="Receiver Mobile" required error={e.receiverPhone?.message} help="For the gate pass record. Nothing is sent to this number.">
          {(p) => <Input {...p} {...register("receiverPhone")} inputMode="tel" autoComplete="off" placeholder="98290 12345" />}
        </FormField>
        <FormField label="Relation to Owner" required error={e.relation?.message}>
          {(p) => <FormSelect control={control} name="relation" options={[...RELATION_OPTIONS]} {...p} />}
        </FormField>
        <FormField label="ID Shown" required error={e.idProofType?.message}>
          {(p) => <FormSelect control={control} name="idProofType" options={[...ID_PROOF_OPTIONS]} placeholder="Choose ID type" {...p} />}
        </FormField>
        <FormField label="ID Last 4 Characters" required error={e.idProofLast4?.message} help="Only the last 4. Never the full Aadhaar or PAN.">
          {(p) => <Input {...p} {...register("idProofLast4")} maxLength={4} autoComplete="off" className="font-mono uppercase" placeholder="4821" />}
        </FormField>
        <FormField label="Odometer Out (km)" required error={e.odometerOut?.message} help={odometerIn != null ? `At check-in: ${formatKm(odometerIn)}` : undefined}>
          {(p) => <Input {...p} {...register("odometerOut")} inputMode="numeric" autoComplete="off" className="txt-numeric" />}
        </FormField>
        <FormField label="Fuel Out" required error={e.fuelOut?.message}>
          {(p) => <FormSelect control={control} name="fuelOut" options={FUEL_OPTIONS} placeholder="Choose fuel level" {...p} />}
        </FormField>
      </div>
      <FormField label="Remarks" error={e.remarks?.message}>
        {(p) => <Textarea {...p} {...register("remarks")} rows={2} placeholder="Collected by driver on owner's call" />}
      </FormField>
      <div className="flex flex-wrap justify-end gap-2">
        {onCancel && (
          <Button type="button" variant="transparent" onClick={onCancel}>
            Keep Current Pass
          </Button>
        )}
        <Button type="submit" disabled={pending || disabled}>
          Issue Gate Pass
        </Button>
      </div>
    </form>
  );
}

// ---------- 4. Verify at gate ----------

export function VerifyPanel({
  current,
  delivered,
  canVerify,
}: {
  current: { id: string; number: string; otpExpiresAt: Date; otpAttempts: number } | null;
  delivered: { at: Date; by: string | null; method: "scan" | "otp" | null } | null;
  canVerify: boolean;
}) {
  const { pending, run } = useDeliveryAction();
  const [outcome, setOutcome] = useState<GateOutcome | null>(null);
  const form = useForm<OtpInput>({ resolver: zodResolver(otpSchema), defaultValues: { otp: "" } });
  const locked = !!current && current.otpAttempts >= MAX_OTP_ATTEMPTS;

  if (delivered) {
    return (
      <Step n={4} title="Verify at Gate" done>
        <GateResult released title="Delivered" detail={`Left the garage ${formatDateTime(delivered.at)}${delivered.by ? `, verified by ${delivered.by}` : ""}${delivered.method ? ` (${delivered.method === "scan" ? "QR scan" : "OTP"})` : ""}.`} />
      </Step>
    );
  }

  return (
    <Step n={4} title="Verify at Gate">
      {!current ? (
        <p className="txt-compact-small text-ui-fg-subtle">Issue a gate pass first. The receiver shows the OTP or the printed QR at the gate.</p>
      ) : !canVerify ? (
        <p className="txt-compact-small text-ui-fg-subtle">Waiting at the gate for {current.number}.</p>
      ) : (
        <>
          {outcome && <GateResult released={outcome.released} detail={outcome.released ? `${outcome.number} verified. ${outcome.jobNumber} is delivered.` : outcome.message} />}
          {locked ? (
            <GateResult released={false} detail={`Too many wrong OTPs for ${current.number}. Issue a new gate pass, or scan the printed QR.`} />
          ) : (
            <form
              method="post"
              noValidate
              autoComplete="off"
              className="flex flex-col gap-3"
              onSubmit={form.handleSubmit((v) => {
                form.reset({ otp: "" });
                run(
                  () => verifyOtpAction(current.id, v),
                  (r) => setOutcome(r.data),
                );
              })}
            >
              <FormField label={`OTP for ${current.number}`} error={form.formState.errors.otp?.message} help={`${MAX_OTP_ATTEMPTS - current.otpAttempts} attempts left · valid until ${formatDateTime(current.otpExpiresAt)}`}>
                {(p) => <Input {...p} {...form.register("otp")} inputMode="numeric" maxLength={6} autoComplete="one-time-code" className="h-12 font-mono txt-compact-large tracking-[0.3em]" placeholder="••••••" />}
              </FormField>
              <Button type="submit" size="large" disabled={pending}>
                Mark Delivered
              </Button>
            </form>
          )}
          <Button variant="secondary" nativeButton={false} render={<Link href={`/delivery/gate?gp=${encodeURIComponent(current.number)}`} />}>
            <ScanLine />
            Open Gate View
          </Button>
        </>
      )}
    </Step>
  );
}
