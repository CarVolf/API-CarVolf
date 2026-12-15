"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { LifeBuoy, LogOut } from "lucide-react";
import { Button } from "@bms-carvolf/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@bms-carvolf/ui/dialog";
import { Textarea } from "@bms-carvolf/ui/textarea";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@bms-carvolf/ui/input-otp";
import { FormField } from "@/components/forms/form-field";
import { SelectInput } from "@/components/forms/fields";
import { exitGarageSupport, openGarageAsSupport } from "@bms-carvolf/core/features/platform/support/actions";
import { SUPPORT_GRANT_MINUTES, SUPPORT_REASONS, supportReasonText } from "@bms-carvolf/core/features/platform/support/grant";

/**
 * Console: open a garage in support mode (Super Admin only; the server checks too). Needs the
 * garage's one-time support code (its Garage Admin issues it in Settings → Support Access) and a
 * reason, kept with the grant and in the garage's activity log (G2).
 */
export function OpenGarageButton({ garageId, garageName }: { garageId: string; garageName: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reasonKey, setReasonKey] = useState("");
  const [details, setDetails] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setCodeError(null);
    startTransition(async () => {
      const r = await openGarageAsSupport(garageId, { reason: supportReasonText(reasonKey, details), code });
      if (!r.ok) {
        const codeMsg = r.fieldErrors?.code?.[0];
        const reasonMsg = r.fieldErrors?.reason?.[0];
        setCodeError(codeMsg ?? null);
        setError(reasonMsg ?? (codeMsg ? null : r.message));
        // A wrong code can't be tried again as typed.
        if (codeMsg) setCode("");
        return;
      }
      setOpen(false);
      setReasonKey("");
      setDetails("");
      setCode("");
      toast.success(r.message);
      router.push(r.data.href);
      router.refresh();
    });
  }

  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <LifeBuoy />
        Open Garage
      </Button>
      <Dialog
        open={open}
        onOpenChange={(o) => {
          if (!o) {
            setReasonKey("");
            setDetails("");
            setCode("");
            setError(null);
            setCodeError(null);
          }
          setOpen(o);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Open {garageName}?</DialogTitle>
            <DialogDescription>
              You&apos;ll work inside this garage with its Garage Admin rights for {SUPPORT_GRANT_MINUTES} minutes. Every change is logged as CarVolf Support. Ask the Garage
              Admin for the support code from Settings → Support Access.
            </DialogDescription>
          </DialogHeader>
          <form id="open-garage-form" method="post" noValidate onSubmit={submit} className="flex flex-col gap-4">
            <FormField label="Support code" required error={codeError ?? undefined} help="6 digits, single use. It expires a few minutes after the garage issues it.">
              {(p) => (
                <InputOTP {...p} maxLength={6} inputMode="numeric" pattern="^[0-9]*$" autoComplete="one-time-code" value={code} onChange={setCode}>
                  <InputOTPGroup>
                    {Array.from({ length: 6 }, (_, i) => (
                      <InputOTPSlot key={i} index={i} />
                    ))}
                  </InputOTPGroup>
                </InputOTP>
              )}
            </FormField>
            <FormField label="Reason" required error={error ?? undefined} help="Saved with this access and in the garage's activity log.">
              {(p) => <SelectInput {...p} value={reasonKey} onChange={setReasonKey} options={SUPPORT_REASONS.map((r) => ({ value: r.value, label: r.label }))} placeholder="Select a reason" />}
            </FormField>
            <FormField
              label="Details"
              required={reasonKey === "other"}
              help={reasonKey === "other" ? "Say why you need to open this garage." : "Optional: the ticket, job card or invoice it's about."}
            >
              {(p) => <Textarea {...p} rows={2} value={details} onChange={(e) => setDetails(e.target.value)} placeholder="Job card JC-0142, ticket 2381" />}
            </FormField>
          </form>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="ghost">Cancel</Button>
            </DialogClose>
            <Button type="submit" form="open-garage-form" disabled={pending || supportReasonText(reasonKey, details).length < 5 || code.length !== 6}>
              {pending ? "Opening…" : "Open Garage"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function timeOfDay(iso: string) {
  return new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
}

/** The strip across the garage app while a Super Admin works in it. */
export function SupportBanner({ garageName, expiresAt }: { garageName: string; expiresAt: string | null }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-2 border border-warning/30 bg-warning-subtle px-4 py-2 text-sm text-warning-text md:rounded-[20px]"
    >
      <p className="flex items-center gap-2">
        <LifeBuoy aria-hidden className="size-4 shrink-0" />
        <span>
          <span className="text-sm font-medium">Support mode</span> · You&apos;re working in {garageName} as CarVolf, with Garage Admin rights
          {expiresAt ? `, until ${timeOfDay(expiresAt)}` : ""}. Every change is logged.
        </span>
      </p>
      <Button
        size="sm"
        variant="outline"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const r = await exitGarageSupport();
            router.push(r.ok ? r.data.href : "/admin/garages");
            router.refresh();
          })
        }
      >
        <LogOut />
        Exit Support Mode
      </Button>
    </div>
  );
}
