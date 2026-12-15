"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { FormField } from "@/components/forms/form-field";
import { FormSelect } from "@/components/forms/fields";
import { Button } from "@bms-carvolf/ui/button";
import { Input } from "@bms-carvolf/ui/input";
import { Textarea } from "@bms-carvolf/ui/textarea";
import { FUEL_LEVELS } from "@bms-carvolf/core/config/checklists";
import type { ActionResult } from "@bms-carvolf/core/lib/action";
import { formatKm } from "@bms-carvolf/utils/format";
import { issueGatePassAction } from "@bms-carvolf/core/features/delivery/actions";
import { gatePassSchema, ID_PROOF_LABELS, ID_PROOF_OPTIONS, RELATION_LABELS, RELATION_OPTIONS, type GatePassFormInput } from "@bms-carvolf/core/features/delivery/schemas";

/* Shared delivery pieces: the invoice and gate pass shapes, and the gate pass form. */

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

export type CurrentPass = {
  id: string;
  number: string;
  receiverName: string;
  receiverPhone: string;
  relation: keyof typeof RELATION_LABELS;
  idProofType: keyof typeof ID_PROOF_LABELS | null;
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
export type FreshOtp = { number: string; otp: string; otpExpiresAt: Date };

export function GatePassForm({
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
        <FormField label="ID Shown" error={e.idProofType?.message} help="Optional.">
          {(p) => <FormSelect control={control} name="idProofType" options={[{ value: "", label: "No ID shown" }, ...ID_PROOF_OPTIONS]} placeholder="Choose ID type" {...p} />}
        </FormField>
        <FormField label="ID Last 4 Characters" error={e.idProofLast4?.message} help="Optional. Only the last 4, never the full Aadhaar or PAN.">
          {(p) => <Input {...p} {...register("idProofLast4")} maxLength={4} autoComplete="off" className="font-mono uppercase" placeholder="4821" />}
        </FormField>
        <FormField label="Odometer Out (km)" required error={e.odometerOut?.message} help={odometerIn != null ? `At check-in: ${formatKm(odometerIn)}` : undefined}>
          {(p) => <Input {...p} {...register("odometerOut")} inputMode="numeric" autoComplete="off" className="tabular-nums" />}
        </FormField>
      </div>
      <FormField label="Remarks" error={e.remarks?.message}>
        {(p) => <Textarea {...p} {...register("remarks")} rows={2} placeholder="Collected by driver on owner's call" />}
      </FormField>
      <div className="flex flex-wrap justify-end gap-2">
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel}>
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
