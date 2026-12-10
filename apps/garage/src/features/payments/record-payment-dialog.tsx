"use client";

import { useMemo, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@bms-carvolf/ui/button";
import { Checkbox } from "@bms-carvolf/ui/checkbox";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@bms-carvolf/ui/dialog";
import { Input } from "@bms-carvolf/ui/input";
import { Textarea } from "@bms-carvolf/ui/textarea";
import { FormField } from "@/components/forms/form-field";
import { FormDatePicker, FormSelect } from "@/components/forms/fields";
import { formatDate, formatINR } from "@bms-carvolf/utils/format";
import { recordPaymentAction } from "@bms-carvolf/core/features/payments/actions";
import {
  allocateOldestFirst,
  paiseToRupeesInput,
  parseRupees,
  PAYMENT_METHOD_OPTIONS,
  referenceField,
  recordPaymentSchema,
  type PayableInvoice,
  type RecordPaymentInput,
} from "@bms-carvolf/core/features/payments/schemas";
import { openInNewTab } from "@bms-carvolf/core/lib/new-tab";

const todayIST = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(
    new Date(),
  );

/**
 * Record Payment: Full / Partial / Pay Later against one or more of a customer's issued
 * invoices. Used from invoices, delivery, payments and completed jobs. The server
 * re-checks every amount under row locks; the UI only guides. On success the toast offers the receipt.
 */
export function RecordPaymentDialog({
  open,
  onOpenChange,
  customerId,
  customerName,
  invoices,
  preselect,
  canPayLater,
  onRecorded,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customerId: string;
  customerName: string;
  /** The customer's issued invoices with a balance. */
  invoices: PayableInvoice[];
  /** Invoice ids ticked when the dialog opens (default: all). */
  preselect?: string[];
  /** payments.edit right: offer Pay Later. */
  canPayLater?: boolean;
  onRecorded?: (r: { paymentId?: string; receiptNumber?: string }) => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const initial = preselect?.length ? preselect : invoices.map((i) => i.id);
  const dueOf = (ids: string[]) =>
    invoices
      .filter((i) => ids.includes(i.id))
      .reduce((s, i) => s + i.total - i.amountPaid, 0);

  const form = useForm<RecordPaymentInput>({
    resolver: zodResolver(recordPaymentSchema, undefined, {
      raw: true,
    }) as never,
    defaultValues: {
      customerId,
      mode: "full",
      method: "cash",
      amount: paiseToRupeesInput(dueOf(initial)),
      reference: "",
      receivedOn: todayIST(),
      note: "",
      invoiceIds: initial,
      dueDate: "",
    },
  });
  const { control, register, handleSubmit, setValue, setError, formState } =
    form;
  const errors = formState.errors;
  const mode = useWatch({ control, name: "mode" });
  const reference = referenceField(useWatch({ control, name: "method" }));
  const watchedIds = useWatch({ control, name: "invoiceIds" });
  const ids = useMemo(() => watchedIds ?? [], [watchedIds]);
  const amountText = useWatch({ control, name: "amount" }) ?? "";
  const due = dueOf(ids);
  const amount = parseRupees(amountText) ?? 0;
  const split = useMemo(
    () =>
      allocateOldestFirst(
        invoices.filter((i) => ids.includes(i.id)),
        Math.min(amount, due),
      ),
    [invoices, ids, amount, due],
  );

  function setMode(m: "full" | "partial" | "pay_later") {
    setValue("mode", m);
    if (m === "full") setValue("amount", paiseToRupeesInput(due));
    if (m === "pay_later" && ids.length > 1) setValue("invoiceIds", [ids[0]!]);
  }

  function toggle(id: string, on: boolean) {
    const next = on ? [...ids, id] : ids.filter((x) => x !== id);
    if (mode === "pay_later") {
      setValue("invoiceIds", on ? [id] : next);
      return;
    }
    setValue("invoiceIds", next);
    if (mode === "full") setValue("amount", paiseToRupeesInput(dueOf(next)));
  }

  function submit(values: RecordPaymentInput) {
    if (values.mode !== "pay_later") {
      const p = parseRupees(values.amount) ?? 0;
      if (p > due) {
        setError("amount", { message: `Only ${formatINR(due / 100)} is due.` });
        return;
      }
    }
    startTransition(async () => {
      const r = await recordPaymentAction(values);
      if (!r.ok) {
        for (const [field, messages] of Object.entries(r.fieldErrors ?? {}))
          setError(field as never, { message: messages[0] });
        toast.error(r.message);
        return;
      }
      // The receipt link rides on the toast: callers often unmount this dialog once the bill is paid.
      const paymentId = r.data.paymentId;
      toast.success(
        r.message,
        paymentId
          ? {
              action: {
                label: "Print Receipt",
                onClick: () => openInNewTab(`/payments/receipts/${paymentId}`),
              },
              duration: 10_000,
            }
          : undefined,
      );
      onRecorded?.(r.data);
      onOpenChange(false);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <>
          <DialogHeader>
            <DialogTitle>Record Payment</DialogTitle>
            <DialogDescription>{customerName}</DialogDescription>
          </DialogHeader>
          <form
            id="record-payment"
            method="post"
            onSubmit={handleSubmit(submit)}
            noValidate
            className="flex flex-col gap-5"
          >
            <div
              role="group"
              aria-label="Payment type"
              className="grid grid-cols-3 gap-2"
            >
              {(
                [
                  ["full", "Full"],
                  ["partial", "Partial"],
                  ...(canPayLater
                    ? ([["pay_later", "Pay Later"]] as const)
                    : []),
                ] as const
              ).map(([value, label]) => (
                <Button
                  key={value}
                  type="button"
                  variant={mode === value ? "default" : "outline"}
                  aria-pressed={mode === value}
                  onClick={() => setMode(value)}
                >
                  {label}
                </Button>
              ))}
            </div>

            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-sm font-medium text-foreground">
                Invoices
              </legend>
              <ul className="flex flex-col rounded-lg border border-border">
                {invoices.map((inv) => {
                  const checked = ids.includes(inv.id);
                  const take = split.find(
                    (s) => s.invoiceId === inv.id,
                  )?.amount;
                  return (
                    <li
                      key={inv.id}
                      className="flex items-center gap-3 border-b border-border px-3 py-2.5 last:border-0"
                    >
                      <Checkbox
                        id={`pay-${inv.id}`}
                        aria-label={`Include ${inv.number}`}
                        checked={checked}
                        onCheckedChange={(on) => toggle(inv.id, on === true)}
                      />
                      <label
                        htmlFor={`pay-${inv.id}`}
                        className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-3 text-sm"
                      >
                        <span>
                          <span className="font-mono">{inv.number}</span>
                          {inv.dueDate && (
                            <span className="text-muted-foreground">
                              {" "}
                              · due {formatDate(inv.dueDate)}
                            </span>
                          )}
                        </span>
                        <span className="tabular-nums">
                          {formatINR((inv.total - inv.amountPaid) / 100)} due
                          {mode !== "pay_later" &&
                            checked &&
                            take != null &&
                            ids.length > 1 && (
                              <span className="text-muted-foreground">
                                {" "}
                                · pays {formatINR(take / 100)}
                              </span>
                            )}
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
              {errors.invoiceIds?.message && (
                <p className="text-sm text-destructive">
                  {errors.invoiceIds.message}
                </p>
              )}
            </fieldset>

            {mode === "pay_later" ? (
              <FormField
                label="Balance Due By"
                required
                error={errors.dueDate?.message}
                help="The vehicle can leave; the balance stays in Outstanding."
              >
                {(p) => (
                  <FormDatePicker
                    {...p}
                    control={control}
                    name="dueDate"
                    fromYear={new Date().getFullYear()}
                  />
                )}
              </FormField>
            ) : (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField
                    label="Amount (₹)"
                    required
                    error={errors.amount?.message}
                    help={`Balance ${formatINR(due / 100)}`}
                  >
                    {(p) => (
                      <Input
                        {...p}
                        {...register("amount")}
                        inputMode="decimal"
                        readOnly={mode === "full"}
                        className="tabular-nums"
                      />
                    )}
                  </FormField>
                  <FormField
                    label="Method"
                    required
                    error={errors.method?.message}
                  >
                    {(p) => (
                      <FormSelect
                        {...p}
                        control={control}
                        name="method"
                        options={[...PAYMENT_METHOD_OPTIONS]}
                      />
                    )}
                  </FormField>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField
                    label={reference.label}
                    required={reference.required}
                    error={errors.reference?.message}
                    help={reference.help}
                  >
                    {(p) => (
                      <Input
                        {...p}
                        {...register("reference")}
                        autoComplete="off"
                      />
                    )}
                  </FormField>
                  <FormField
                    label="Received On"
                    required
                    error={errors.receivedOn?.message}
                  >
                    {(p) => (
                      <FormDatePicker
                        {...p}
                        control={control}
                        name="receivedOn"
                        fromYear={2020}
                      />
                    )}
                  </FormField>
                </div>
                <FormField label="Note" error={errors.note?.message}>
                  {(p) => <Textarea {...p} {...register("note")} rows={2} />}
                </FormField>
              </>
            )}
          </form>
          <DialogFooter>
            <DialogClose asChild><Button variant="ghost">Cancel</Button></DialogClose>
            <Button
              type="submit"
              form="record-payment"
              disabled={pending || ids.length === 0}
            >
              {pending
                ? "Saving…"
                : mode === "pay_later"
                  ? "Allow Pay Later"
                  : "Record Payment"}
            </Button>
          </DialogFooter>
        </>
      </DialogContent>
    </Dialog>
  );
}
