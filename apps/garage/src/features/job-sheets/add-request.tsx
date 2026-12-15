"use client";

import { useState } from "react";
import { ListPlus } from "lucide-react";
import { FormField } from "@/components/forms/form-field";
import { Button } from "@bms-carvolf/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@bms-carvolf/ui/dialog";
import { Input } from "@bms-carvolf/ui/input";
import { Presence } from "@bms-carvolf/ui/presence";
import { addRequestToSheet } from "@bms-carvolf/core/features/job-sheets/actions";
import { useSheetAction } from "./sheet-actions";

/** Add Request, in the Requested Service header: more work the customer asked for after the job card was made. */
export function AddRequestButton({ woId }: { woId: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        <ListPlus />
        Add Request
      </Button>
      <Presence open={open}>{(o) => <AddRequestDialog woId={woId} open={o} onOpenChange={setOpen} />}</Presence>
    </>
  );
}

function AddRequestDialog({ woId, open, onOpenChange }: { woId: string; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { pending, run } = useSheetAction();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (text.trim().length < 2) {
      setError("Describe the requested service.");
      return;
    }
    setError(null);
    run(() => addRequestToSheet(woId, { text }), () => onOpenChange(false));
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add Requested Service</DialogTitle>
          <DialogDescription>Added to Requested Service to tick off, and to the printed job card.</DialogDescription>
        </DialogHeader>
        <form id="add-request-form" method="post" noValidate onSubmit={submit}>
          <FormField label="Requested Service" required error={error ?? undefined}>
            {(p) => <Input {...p} value={text} onChange={(e) => setText(e.target.value)} maxLength={160} placeholder="Wiper Blades Replace" autoFocus />}
          </FormField>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" form="add-request-form" disabled={pending}>
            {pending ? "Adding…" : "Add Request"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
