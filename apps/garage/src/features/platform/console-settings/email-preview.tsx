"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Send } from "lucide-react";
import { Button } from "@bms-carvolf/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@bms-carvolf/ui/card";
import { cn } from "@bms-carvolf/ui/utils";
import { sendTestEmail } from "@bms-carvolf/core/features/platform/console-settings/actions";

type Sample = { key: string; label: string; subject: string; html: string };

/** Console Settings → Emails: every template with sample data, and a test send to yourself. */
export function EmailPreview({ samples, configured, myEmail }: { samples: Sample[]; configured: boolean; myEmail: string }) {
  const [current, setCurrent] = useState(samples[0]!.key);
  const [pending, start] = useTransition();
  const shown = samples.find((s) => s.key === current) ?? samples[0]!;
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[220px_minmax(0,1fr)]">
      <nav aria-label="Email templates" className="flex flex-col overflow-hidden rounded-card border border-border bg-card">
        {samples.map((s) => (
          <button
            key={s.key}
            type="button"
            aria-current={s.key === current ? "true" : undefined}
            onClick={() => setCurrent(s.key)}
            className={cn("border-b border-border px-4 py-3 text-left text-sm last:border-0 hover:bg-accent", s.key === current && "bg-info-subtle font-medium text-primary")}
          >
            {s.label}
          </button>
        ))}
      </nav>
      <Card className="gap-0 py-0">
        <CardHeader className="py-4">
          <CardTitle>{shown.label}</CardTitle>
          <CardDescription>Subject: {shown.subject}</CardDescription>
          <CardAction>
            <Button
              variant="outline"
              size="sm"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const r = await sendTestEmail(shown.key);
                  if (r.ok) toast.success(r.message ?? "Sent.");
                  else toast.error(r.message);
                })
              }
            >
              <Send />
              {pending ? "Sending…" : "Send Test to Me"}
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent className="border-t border-border p-0">
          {!configured && (
            <p className="border-b border-border bg-warning-subtle px-4 py-2 text-sm text-warning-text">
              Email sending isn&apos;t set up yet (RESEND_API_KEY and EMAIL_FROM). Test emails go to {myEmail} once it is.
            </p>
          )}
          {/* Same origin so the app's image policy lets the logo load; scripts stay blocked. */}
          <iframe title={`${shown.label} preview`} srcDoc={shown.html} sandbox="allow-same-origin" className="h-[720px] w-full bg-white" />
        </CardContent>
      </Card>
    </div>
  );
}
