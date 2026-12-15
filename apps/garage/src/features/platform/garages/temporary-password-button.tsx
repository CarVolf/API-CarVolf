"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Copy, KeySquare } from "lucide-react";
import { Button } from "@bms-carvolf/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@bms-carvolf/ui/dialog";
import { Input } from "@bms-carvolf/ui/input";
import { useKept } from "@bms-carvolf/ui/presence-for";
import { setOwnerTemporaryPasswordAction } from "@bms-carvolf/core/features/platform/garages/actions";

type Issued = { name: string; email: string; password: string };

/**
 * Super Admin: give the garage owner a temporary password to read out or send. Confirms first
 * (their current password stops working), then shows the password once. The owner must
 * replace it at their next sign-in.
 */
export function TemporaryPasswordButton({ garageId, ownerName }: { garageId: string; ownerName: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [issued, setIssued] = useState<Issued | null>(null);
  // Keep the last value on screen while the dialog fades out after it is cleared.
  const shown = useKept(issued);

  function issue() {
    setError(null);
    startTransition(async () => {
      const r = await setOwnerTemporaryPasswordAction(garageId);
      if (!r.ok) {
        setError(r.message);
        return;
      }
      setConfirming(false);
      setIssued(r.data);
      router.refresh();
    });
  }

  return (
    <>
      <Button variant="outline" onClick={() => setConfirming(true)}>
        <KeySquare />
        Set Temporary Password
      </Button>

      <Dialog
        open={confirming}
        onOpenChange={(o) => {
          if (!o) setError(null);
          setConfirming(o);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Set a temporary password for {ownerName}?</DialogTitle>
            <DialogDescription>
              Their current password and any unused login link stop working, and they&apos;re signed out everywhere. At their next sign-in they must choose their own password.
            </DialogDescription>
          </DialogHeader>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <DialogClose asChild><Button variant="ghost">Cancel</Button></DialogClose>
            <Button variant="destructive" disabled={pending} onClick={issue}>
              {pending ? "Setting…" : "Set Temporary Password"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Shown once: dropping it from state on close means it can't be reopened. */}
      <Dialog open={issued !== null} onOpenChange={(o) => !o && setIssued(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Temporary Password for {shown?.name}</DialogTitle>
            <DialogDescription>Send it to them privately, for example on WhatsApp. They sign in with their email and this password, then choose their own.</DialogDescription>
          </DialogHeader>
          <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-3 text-sm">
            <dt className="text-muted-foreground">Sign In At</dt>
            <dd className="text-foreground">{typeof window === "undefined" ? "" : `${window.location.origin}/login`}</dd>
            <dt className="text-muted-foreground">Email</dt>
            <dd className="text-foreground">{shown?.email}</dd>
          </dl>
          <div className="flex gap-2">
            <Input aria-label="Temporary password" readOnly value={shown?.password ?? ""} className="font-mono" onFocus={(e) => e.currentTarget.select()} />
            <Button
              variant="outline"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(shown?.password ?? "");
                  toast.success("Password copied.");
                } catch {
                  toast.error("Couldn't copy. Select the password and copy it manually.");
                }
              }}
            >
              <Copy />
              Copy
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">It isn&apos;t shown again. If it&apos;s lost, set a new one.</p>
          <DialogFooter>
            <DialogClose asChild><Button>Done</Button></DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
