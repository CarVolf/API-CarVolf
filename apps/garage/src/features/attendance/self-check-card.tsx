"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { LogIn, LogOut, MapPin } from "lucide-react";
import { Button } from "@bms-carvolf/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@bms-carvolf/ui/card";
import { Input } from "@bms-carvolf/ui/input";
import { FormField } from "@/components/forms/form-field";
import { selfCheckIn, selfCheckOut } from "@bms-carvolf/core/features/attendance/actions";
import { DayBadge } from "./day-badge";
import type { DayKind } from "@bms-carvolf/core/features/attendance/rules";

export type SelfCheckState = {
  dateLabel: string;
  shift: string;
  inLabel: string;
  outLabel: string;
  worked: string;
  kind: DayKind;
  statusLabel?: string;
  /** What the button does next. */
  next: "in" | "out" | "done" | "on_leave";
  requireQr: boolean;
  requireLocation: boolean;
  /** The QR code is set up (needed when requireQr). */
  qrReady: boolean;
};

function position(): Promise<{ latitude: number; longitude: number }> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error("This phone or browser can't share its location."));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ latitude: p.coords.latitude, longitude: p.coords.longitude }),
      (err) => reject(new Error(err.code === 1 ? "Location permission was denied. Allow location for this site and try again." : "Couldn't get your location. Try again outdoors or near a window.")),
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 0 },
    );
  });
}

/** Today's check-in for the signed-in person: garage QR code and location, as the garage asks. */
export function SelfCheckCard({ state, initialCode }: { state: SelfCheckState; initialCode: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [code, setCode] = useState(initialCode);
  const [codeError, setCodeError] = useState<string>();
  const [locationMsg, setLocationMsg] = useState<string>();

  function go() {
    setCodeError(undefined);
    setLocationMsg(undefined);
    startTransition(async () => {
      let where: { latitude: number; longitude: number } | null = null;
      if (state.requireLocation) {
        try {
          setLocationMsg("Getting your location…");
          where = await position();
          setLocationMsg(undefined);
        } catch (err) {
          setLocationMsg((err as Error).message);
          return;
        }
      }
      const input = { code: code.trim(), latitude: where?.latitude ?? null, longitude: where?.longitude ?? null };
      const r = state.next === "in" ? await selfCheckIn(input) : await selfCheckOut(input);
      if (!r.ok) {
        if (r.fieldErrors?.code) setCodeError(r.fieldErrors.code[0]);
        else if (r.fieldErrors?.location) setLocationMsg(r.fieldErrors.location[0]);
        else toast.error(r.message);
        return;
      }
      toast.success(r.message);
      // Drop ?code= from the address bar once it has done its job.
      router.replace("/attendance/me");
      router.refresh();
    });
  }

  const blocked = state.requireQr && !state.qrReady;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Today</CardTitle>
        <CardDescription>
          {state.dateLabel} · Shift {state.shift}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
          <DayBadge kind={state.kind} label={state.statusLabel} />
          <span>
            In <span className="font-medium tabular-nums">{state.inLabel}</span>
          </span>
          <span>
            Out <span className="font-medium tabular-nums">{state.outLabel}</span>
          </span>
          <span>
            Worked <span className="font-medium tabular-nums">{state.worked}</span>
          </span>
        </div>

        {state.next === "done" && <p className="text-sm text-muted-foreground">You have checked out for today.</p>}
        {state.next === "on_leave" && <p className="text-sm text-muted-foreground">You are on leave today. Ask your manager to change it if you came in.</p>}
        {blocked && (state.next === "in" || state.next === "out") && (
          <p className="text-sm text-muted-foreground">The garage QR code isn&apos;t set up yet. Ask your manager to create it in Attendance → Settings.</p>
        )}

        {(state.next === "in" || state.next === "out") && !blocked && (
          <form
            method="post"
            noValidate
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              go();
            }}
          >
            {state.requireQr && (
              <FormField label="Garage Code" required error={codeError} help={initialCode ? "Filled in from the QR you scanned." : "Scan the QR at the entrance with your camera, or type the code under it."}>
                {(p) => (
                  <Input
                    {...p}
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    autoCapitalize="characters"
                    autoComplete="off"
                    spellCheck={false}
                    className="max-w-60 font-mono tracking-widest"
                    placeholder="ABCD2345"
                  />
                )}
              </FormField>
            )}
            {state.requireLocation && (
              <p className="flex items-start gap-2 text-sm text-muted-foreground">
                <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>{locationMsg ?? "Your phone's location is checked against the garage. Only the distance is saved."}</span>
              </p>
            )}
            <div>
              <Button type="submit" size="lg" disabled={pending} className="w-full sm:w-auto">
                {state.next === "in" ? <LogIn /> : <LogOut />}
                {pending ? "Checking…" : state.next === "in" ? "Check In" : "Check Out"}
              </Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
