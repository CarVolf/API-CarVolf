"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { KeyRound, Search } from "lucide-react";
import { FormField } from "@/components/forms/form-field";
import { Button } from "@bms-carvolf/ui/button";
import { Card, CardContent } from "@bms-carvolf/ui/card";
import { Input } from "@bms-carvolf/ui/input";
import { formatDateTime } from "@bms-carvolf/utils/format";
import { formatMobile } from "@bms-carvolf/core/lib/validation";
import { verifyOtpAction, verifyScanAction } from "@bms-carvolf/core/features/delivery/actions";
import { GateResult } from "./gate-result";
import type { GateLookup } from "@bms-carvolf/core/features/delivery/queries";
import { ID_PROOF_LABELS, MAX_OTP_ATTEMPTS, otpSchema, RELATION_LABELS, type OtpInput } from "@bms-carvolf/core/features/delivery/schemas";
import type { GateOutcome } from "@bms-carvolf/core/features/delivery/service";

const STATE_MESSAGE: Record<Exclude<GateLookup["state"], "active">, (p: GateLookup) => string> = {
  used: (p) => `${p.number} was already used${p.verifiedAt ? ` on ${formatDateTime(p.verifiedAt)}` : ""}.`,
  revoked: (p) => `${p.number} was cancelled. Ask the service desk for the current gate pass.`,
  not_ready: (p) => `${p.jobNumber} isn't cleared for delivery. Send the customer to the service desk.`,
};

/**
 * Tablet gate view: one pass at a time, from a scanned QR (?token=) or a gate pass number plus
 * OTP. Big controls, and an unmissable green / red answer. The scan token is held only to send
 * back on Release; it is never rendered.
 */
export function GateView({ mode, lookup, token, searched }: { mode: "scan" | "otp" | "idle"; lookup: GateLookup | null; token: string | null; searched: string | null }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [outcome, setOutcome] = useState<GateOutcome | null>(null);
  const [query, setQuery] = useState(searched ?? "");
  const otpForm = useForm<OtpInput>({ resolver: zodResolver(otpSchema), defaultValues: { otp: "" } });

  function release(action: () => ReturnType<typeof verifyScanAction>) {
    startTransition(async () => {
      const r = await action();
      if (!r.ok) {
        toast.error(r.message);
        return;
      }
      setOutcome(r.data);
      router.refresh();
    });
  }

  function find(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const n = query.trim().toUpperCase();
    setOutcome(null);
    router.replace(n ? `/delivery/gate?gp=${encodeURIComponent(n)}` : "/delivery/gate", { scroll: false });
  }

  const nextVehicle = () => {
    setOutcome(null);
    setQuery("");
    otpForm.reset({ otp: "" });
    router.replace("/delivery/gate", { scroll: false });
  };

  const blocked = lookup && lookup.state !== "active" ? STATE_MESSAGE[lookup.state](lookup) : null;
  const locked = !!lookup && lookup.otpAttempts >= MAX_OTP_ATTEMPTS;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      {outcome ? (
        <>
          <GateResult
            size="large"
            released={outcome.released}
            detail={outcome.released ? `${lookup?.registrationNo ?? outcome.jobNumber} · ${outcome.number} verified. The visit is closed.` : outcome.message}
          />
          {outcome.released ? (
            <Button size="lg" className="h-14" onClick={nextVehicle}>
              Next Vehicle
            </Button>
          ) : (
            <Button size="lg" variant="outline" onClick={() => setOutcome(null)}>
              Back
            </Button>
          )}
        </>
      ) : (
        <>
          {mode === "scan" && !lookup && <GateResult size="large" released={false} detail="This QR code doesn't match a gate pass at this garage. Send the customer to the service desk." />}
          {mode === "otp" && !lookup && searched && <GateResult size="large" released={false} detail={`No gate pass ${searched} at this garage. Check the number on the pass.`} />}
          {lookup && blocked && <GateResult size="large" released={false} detail={blocked} />}

          {lookup && (
            <Card>
              <CardContent className="flex flex-col gap-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-mono text-2xl font-semibold">{lookup.registrationNo}</p>
                  <p className="font-mono text-sm text-muted-foreground">{lookup.number}</p>
                </div>
                <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                  <div>
                    <dt className="text-sm text-muted-foreground">Vehicle</dt>
                    <dd className="text-base">
                      {lookup.vehicle}
                      {lookup.colour ? ` · ${lookup.colour}` : ""}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-sm text-muted-foreground">Owner</dt>
                    <dd className="text-base">{lookup.customerName}</dd>
                  </div>
                  <div>
                    <dt className="text-sm text-muted-foreground">Receiver</dt>
                    <dd className="text-base">
                      {lookup.receiverName} · {RELATION_LABELS[lookup.relation]}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-sm text-muted-foreground">Check ID</dt>
                    <dd className="text-base">
                      {lookup.idProofType ? ID_PROOF_LABELS[lookup.idProofType] : "Not recorded"}
                      {lookup.idProofType && lookup.idProofLast4 ? <> ending <span className="font-mono">{lookup.idProofLast4}</span></> : null}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-sm text-muted-foreground">Mobile</dt>
                    <dd className="text-base tabular-nums">{formatMobile(lookup.receiverPhone)}</dd>
                  </div>
                  <div>
                    <dt className="text-sm text-muted-foreground">Job ID</dt>
                    <dd className="text-base font-mono">{lookup.jobNumber}</dd>
                  </div>
                </dl>
                <p className="text-sm text-muted-foreground">Match the registration plate and the receiver&apos;s ID before releasing.</p>

                {lookup.state === "active" && mode === "scan" && token && (
                  <Button size="lg" className="h-16 text-base font-medium" disabled={pending} onClick={() => release(() => verifyScanAction(token))}>
                    Release Vehicle
                  </Button>
                )}

                {lookup.state === "active" && mode === "otp" && (
                  locked ? (
                    <GateResult released={false} detail={`Too many wrong OTPs for ${lookup.number}. The service desk must issue a new gate pass, or scan the printed QR.`} />
                  ) : (
                    <form
                      method="post"
                      noValidate
                      autoComplete="off"
                      className="flex flex-col gap-3"
                      onSubmit={otpForm.handleSubmit((v) => {
                        otpForm.reset({ otp: "" });
                        release(() => verifyOtpAction(lookup.passId, v));
                      })}
                    >
                      <FormField
                        label="OTP from the Receiver"
                        error={otpForm.formState.errors.otp?.message}
                        help={`${MAX_OTP_ATTEMPTS - lookup.otpAttempts} attempts left · valid until ${formatDateTime(lookup.otpExpiresAt)}`}
                      >
                        {(p) => (
                          <Input {...p} {...otpForm.register("otp")} inputMode="numeric" maxLength={6} autoComplete="one-time-code" className="h-14 font-mono text-2xl font-semibold tracking-[0.4em]" placeholder="••••••" />
                        )}
                      </FormField>
                      <Button type="submit" size="lg" className="h-16 text-base font-medium" disabled={pending}>
                        <KeyRound />
                        Release Vehicle
                      </Button>
                    </form>
                  )
                )}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardContent>
              <form method="post" noValidate onSubmit={find} className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <FormField label="Gate Pass Number" className="flex-1" help="Or scan the QR on the printed pass with the tablet camera.">
                  {(p) => <Input {...p} value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off" className="h-12 font-mono uppercase text-base" placeholder="GP-2026-0077" />}
                </FormField>
                <Button type="submit" size="lg" variant={lookup ? "outline" : "default"} className="sm:mb-7">
                  <Search />
                  Find Pass
                </Button>
              </form>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
