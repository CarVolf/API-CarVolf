"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { LifeBuoy } from "lucide-react";
import { Button } from "@bms-carvolf/ui/button";
import { Card, CardContent } from "@bms-carvolf/ui/card";
import { SUPPORT_CODE_MINUTES } from "@bms-carvolf/core/features/platform/support/grant";
import { issueSupportCodeAction } from "@bms-carvolf/core/features/settings/support-code-actions";

function timeOfDay(iso: string) {
  return new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
}

/**
 * Settings → Support Access (Garage Admin). CarVolf support can open the garage only with a code
 * issued here. The code is shown once; issuing another stops the earlier one working.
 */
export function SupportCodeCard() {
  const [issued, setIssued] = useState<{ code: string; expiresAt: string } | null>(null);
  const [pending, startTransition] = useTransition();

  function issue() {
    startTransition(async () => {
      const r = await issueSupportCodeAction();
      if (!r.ok) {
        toast.error(r.message);
        return;
      }
      setIssued(r.data);
    });
  }

  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <div className="flex items-start gap-3">
          <LifeBuoy aria-hidden className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
          <div className="flex flex-col gap-1">
            <h2 className="text-base font-medium">Support code</h2>
            <p className="text-sm text-muted-foreground">
              CarVolf support can open your garage only with a code from here. Give it to them when you ask for help. It works once, for {SUPPORT_CODE_MINUTES} minutes, and their
              access then lasts up to an hour. Every change they make is in your activity log.
            </p>
          </div>
        </div>
        {issued && (
          <div role="status" className="flex flex-col gap-1 rounded-[16px] border border-border px-4 py-3">
            <span className="font-mono text-2xl tracking-[0.3em] tabular-nums">{issued.code}</span>
            <span className="text-sm text-muted-foreground">Valid until {timeOfDay(issued.expiresAt)}. It won&apos;t be shown again.</span>
          </div>
        )}
        <div>
          <Button variant={issued ? "outline" : "default"} disabled={pending} onClick={issue}>
            {pending ? "Issuing…" : issued ? "Issue New Code" : "Issue Support Code"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
