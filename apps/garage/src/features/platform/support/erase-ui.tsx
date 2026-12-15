"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { Button } from "@bms-carvolf/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@bms-carvolf/ui/dialog";
import { Input } from "@bms-carvolf/ui/input";
import { Presence } from "@bms-carvolf/ui/presence";
import { eraseGarageRecord } from "@bms-carvolf/core/features/platform/support/erase-actions";
import type { EraseKind } from "@bms-carvolf/core/features/platform/support/erase-records";

const WHAT: Record<EraseKind, { label: string; effect: string }> = {
  service_order: { label: "Job Card", effect: "Its tasks, lines and QC checks go with it. Reserved parts go back to available stock; parts already fitted stay used." },
  estimate: { label: "Estimate", effect: "Every version of this estimate goes. A Job Card already made from it stays." },
  invoice: { label: "Invoice", effect: "Its lines go, and so do payments that paid only this invoice. A counter sale's parts go back into stock. The invoice number is not reused." },
  purchase_order: { label: "Purchase Order", effect: "Its lines go. Goods already received stay in stock." },
};

/**
 * Super Admin only (support mode): permanently delete this record after typing its number.
 * Render it only when `ctx.support` is true; the action checks again.
 */
export function SuperAdminDeleteButton({ kind, id, number }: { kind: EraseKind; id: string; number: string | null }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant="destructive" onClick={() => setOpen(true)}>
        <Trash2 />
        Delete
      </Button>
      <Presence open={open}>{(o) => <EraseDialog open={o} onOpenChange={setOpen} kind={kind} id={id} number={number ?? "DELETE"} />}</Presence>
    </>
  );
}

function EraseDialog({ open, onOpenChange, kind, id, number }: { open: boolean; onOpenChange: (o: boolean) => void; kind: EraseKind; id: string; number: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);
  const what = WHAT[kind];
  const matches = typed.trim().toUpperCase() === number.toUpperCase();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!matches) return;
    startTransition(async () => {
      const r = await eraseGarageRecord({ kind, id, confirm: typed });
      if (!r.ok) {
        setError(r.message);
        return;
      }
      toast.success(r.message);
      onOpenChange(false);
      router.push(r.data.href);
    });
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !pending && onOpenChange(o)}>
      <DialogContent>
        <form method="post" onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>
              Delete {what.label} {number === "DELETE" ? "(draft)" : number}?
            </DialogTitle>
            <DialogDescription>This can&apos;t be undone. {what.effect}</DialogDescription>
          </DialogHeader>
          <label className="flex flex-col gap-2 text-sm font-medium">
            <span>
              Type <span className="font-mono">{number}</span> to confirm
            </span>
            <Input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" className="font-mono" aria-invalid={error ? true : undefined} />
            {error && <span className="text-xs font-normal text-destructive">{error}</span>}
          </label>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" variant="destructive" disabled={!matches || pending}>
              {pending ? "Deleting…" : "Delete Permanently"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
