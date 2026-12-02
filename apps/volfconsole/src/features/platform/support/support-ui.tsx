"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { LifeBuoy, LogOut } from "lucide-react";
import { Button } from "@bms-carvolf/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@bms-carvolf/ui/dialog";
import { Textarea } from "@bms-carvolf/ui/textarea";
import { FormField } from "@/components/forms/form-field";
import { exitGarageSupport, openGarageAsSupport } from "./actions";
import { SUPPORT_GRANT_MINUTES } from "./grant";

/**
 * Console: open a garage in support mode (Super Admin only; the server checks too). Asks why first:
 * the reason is kept with the grant and in the garage's activity log (G2).
 */
export function OpenGarageButton({ garageId, garageName }: { garageId: string; garageName: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const r = await openGarageAsSupport(garageId, { reason });
      if (!r.ok) {
        setError(r.fieldErrors?.reason?.[0] ?? r.message);
        return;
      }
      setOpen(false);
      setReason("");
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
            setReason("");
            setError(null);
          }
          setOpen(o);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Open {garageName}?</DialogTitle>
            <DialogDescription>
              You&apos;ll work inside this garage with its Garage Admin rights for {SUPPORT_GRANT_MINUTES} minutes. Every change is logged as CarVolf Support.
            </DialogDescription>
          </DialogHeader>
          <form id="open-garage-form" method="post" noValidate onSubmit={submit} className="flex flex-col gap-4">
            <FormField label="Reason" required error={error ?? undefined} help="Saved with this access and in the garage's activity log.">
              {(p) => <Textarea {...p} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Owner asked us to fix job card JC-0142 (ticket 2381)" />}
            </FormField>
          </form>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="ghost">Cancel</Button>
            </DialogClose>
            <Button type="submit" form="open-garage-form" disabled={pending || reason.trim().length < 5}>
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
