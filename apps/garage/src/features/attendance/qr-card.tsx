"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Printer, RefreshCw } from "lucide-react";
import { Button } from "@bms-carvolf/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@bms-carvolf/ui/card";
import { NEW_TAB } from "@bms-carvolf/core/lib/new-tab";
import { regenerateQrCode } from "@bms-carvolf/core/features/attendance/actions";

/** The code on the garage QR poster, with Print Poster and New Code. */
export function QrCard({ code }: { code: string | null }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [confirm, setConfirm] = useState(false);

  function regenerate() {
    startTransition(async () => {
      const r = await regenerateQrCode();
      setConfirm(false);
      if (!r.ok) return void toast.error(r.message);
      toast.success(r.message);
      router.refresh();
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Garage QR Code</CardTitle>
        <CardDescription>Staff scan the poster with their phone camera, or type this code in My Attendance. A new code stops old posters working.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap items-center gap-3">
        {code ? <span className="rounded-md bg-muted px-3 py-2 font-mono text-lg font-semibold tracking-widest">{code}</span> : <span className="text-sm text-muted-foreground">No code yet.</span>}
        <div className="ml-auto flex flex-wrap gap-2">
          {code && (
            <Button asChild variant="outline">
              <Link href="/attendance/qr" {...NEW_TAB}>
                <Printer />
                Print Poster
              </Link>
            </Button>
          )}
          {code && !confirm ? (
            <Button variant="ghost" onClick={() => setConfirm(true)} disabled={pending}>
              <RefreshCw />
              New Code
            </Button>
          ) : (
            <Button variant={code ? "destructive" : "default"} onClick={regenerate} disabled={pending}>
              {code ? "Replace Code" : "Create Code"}
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
