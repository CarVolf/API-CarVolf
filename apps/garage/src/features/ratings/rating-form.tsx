"use client";

import { useState, useTransition } from "react";
import { Star } from "lucide-react";
import { Button } from "@bms-carvolf/ui/button";
import { FormField } from "@/components/forms/form-field";
import { Input } from "@bms-carvolf/ui/input";
import { Textarea } from "@bms-carvolf/ui/textarea";
import { cn } from "@bms-carvolf/ui/utils";
import { submitRating } from "@bms-carvolf/core/features/ratings/public-actions";

const WORDS = ["", "Poor", "Fair", "Good", "Very good", "Excellent"];

function Stars({ id, label, value, onChange, error }: { id: string; label: string; value: number; onChange: (n: number) => void; error?: string }) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend id={id} className="text-sm font-medium">
        {label}
        <span className="text-destructive" aria-hidden>
          *
        </span>
      </legend>
      <div role="radiogroup" aria-labelledby={id} className="flex items-center gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={`${n} of 5, ${WORDS[n]}`}
            onClick={() => onChange(n)}
            className="rounded-md p-1 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <Star className={cn("size-8", n <= value ? "fill-warning text-warning" : "text-muted-foreground")} aria-hidden />
          </button>
        ))}
        <span className="ml-2 text-sm text-muted-foreground">{WORDS[value]}</span>
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </fieldset>
  );
}

/** Two ratings, an optional comment, and the last 4 digits of the mobile to confirm it's them. */
export function RatingForm({ token, firstName }: { token: string; firstName: string }) {
  const [pending, start] = useTransition();
  const [service, setService] = useState(0);
  const [garage, setGarage] = useState(0);
  const [comment, setComment] = useState("");
  const [last4, setLast4] = useState("");
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [done, setDone] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  if (done) {
    return (
      <section className="rounded-xl border border-border bg-card p-5" role="status">
        <h2 className="text-base font-semibold">Thank you, {firstName}</h2>
        <p className="mt-1 text-sm text-muted-foreground">Your rating has been sent to the garage.</p>
      </section>
    );
  }

  return (
    <form
      method="post"
      noValidate
      className="flex flex-col gap-5 rounded-xl border border-border bg-card p-5"
      onSubmit={(e) => {
        e.preventDefault();
        const next: Record<string, string | undefined> = {};
        if (!service) next.serviceRating = "Rate the service.";
        if (!garage) next.garageRating = "Rate the garage.";
        if (!/^\d{4}$/.test(last4)) next.phoneLast4 = "Enter the last 4 digits of your mobile number.";
        setErrors(next);
        if (Object.values(next).some(Boolean)) return;
        start(async () => {
          const r = await submitRating(token, { phoneLast4: last4, serviceRating: String(service), garageRating: String(garage), comment });
          if (!r.ok) {
            setErrors({ phoneLast4: r.fieldErrors?.phoneLast4?.[0] });
            setMessage(r.fieldErrors ? null : r.message);
            return;
          }
          setDone(true);
        });
      }}
    >
      <div>
        <h2 className="text-base font-semibold">How was your visit, {firstName}?</h2>
        <p className="mt-1 text-sm text-muted-foreground">Your rating goes to the garage. It takes a few seconds.</p>
      </div>
      <Stars id="rate-service" label="Service on Your Vehicle" value={service} onChange={setService} error={errors.serviceRating} />
      <Stars id="rate-garage" label="The Garage Overall" value={garage} onChange={setGarage} error={errors.garageRating} />
      <FormField label="Anything to Add?" help="Optional.">
        {(p) => <Textarea {...p} value={comment} onChange={(e) => setComment(e.target.value)} rows={3} maxLength={500} placeholder="Quick service and clear explanation of the work." />}
      </FormField>
      <FormField label="Last 4 Digits of Your Mobile" required error={errors.phoneLast4} help="Confirms this visit is yours.">
        {(p) => (
          <Input
            {...p}
            value={last4}
            onChange={(e) => setLast4(e.target.value.replace(/\D/g, "").slice(0, 4))}
            inputMode="numeric"
            autoComplete="off"
            maxLength={4}
            className="w-32 text-center font-mono tracking-widest"
            placeholder="1234"
          />
        )}
      </FormField>
      {message && (
        <p className="text-sm text-destructive" role="alert">
          {message}
        </p>
      )}
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Sending…" : "Send Rating"}
      </Button>
    </form>
  );
}
