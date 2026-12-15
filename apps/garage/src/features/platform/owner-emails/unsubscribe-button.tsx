"use client";

import { useState, useTransition } from "react";
import { Button } from "@bms-carvolf/ui/button";
import { unsubscribeGarage } from "@bms-carvolf/core/features/platform/owner-emails/unsubscribe-actions";

export function UnsubscribeButton({ garageId, signature }: { garageId: string; signature: string }) {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  if (result?.ok) return <p role="status" className="text-sm font-medium">Done. You won&apos;t get CarVolf offers for this garage.</p>;
  return (
    <div className="flex flex-col gap-2">
      <Button
        className="self-start"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await unsubscribeGarage(garageId, signature);
            setResult({ ok: r.ok, message: r.message ?? "" });
          })
        }
      >
        {pending ? "Unsubscribing…" : "Unsubscribe from Offers"}
      </Button>
      {result && !result.ok && (
        <p className="text-sm text-destructive" role="alert">
          {result.message}
        </p>
      )}
    </div>
  );
}
