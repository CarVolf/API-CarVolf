"use client";

import { useEffect, useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { Button } from "@bms-carvolf/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@bms-carvolf/ui/dialog";
import { Input } from "@bms-carvolf/ui/input";
import { Label } from "@bms-carvolf/ui/label";
import { Presence } from "@bms-carvolf/ui/presence";
import { useIsSuperAdmin } from "../console-role";
import type { DeleteAllPreview } from "@bms-carvolf/core/features/platform/masters/delete-all";
import { deleteAllMaster, previewDeleteAll } from "@bms-carvolf/core/features/platform/masters/delete-all-actions";
import { DELETE_ALL_PHRASE, type DeleteAllKind } from "@bms-carvolf/core/features/platform/masters/schemas";

/** "Delete All" for one master list. Super Admins only; renders nothing for Admins (the server re-checks). */
export function DeleteAllButton({ kind }: { kind: DeleteAllKind }) {
  const superAdmin = useIsSuperAdmin();
  const [open, setOpen] = useState(false);
  if (!superAdmin) return null;
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <Trash2 />
        Delete All
      </Button>
      <Presence open={open}>{(o) => <DeleteAllDialog kind={kind} open={o} onClose={() => setOpen(false)} />}</Presence>
    </>
  );
}

function DeleteAllDialog({ kind, open, onClose }: { kind: DeleteAllKind; open: boolean; onClose: () => void }) {
  const router = useRouter();
  const inputId = useId();
  const [preview, setPreview] = useState<DeleteAllPreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [phrase, setPhrase] = useState("");
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    let live = true;
    previewDeleteAll(kind).then((r) => {
      if (!live) return;
      if (r.ok) setPreview(r.data);
      else setError(r.message ?? "Couldn't count the rows.");
    });
    return () => {
      live = false;
    };
  }, [kind]);

  const empty = preview !== null && preview.deletes.length === 0;
  const ready = preview !== null && !empty && phrase.trim() === DELETE_ALL_PHRASE;
  const formId = `${inputId}-form`;
  const submit = () =>
    ready &&
    !pending &&
    startTransition(async () => {
      const r = await deleteAllMaster(kind, phrase);
      if (!r.ok) {
        toast.error(r.message);
        return;
      }
      toast.success(r.message ?? "Deleted.");
      onClose();
      router.refresh();
    });

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete {preview?.title ?? "all"}?</DialogTitle>
          <DialogDescription>This clears the whole list, not only the rows the filters show. It can&apos;t be undone.</DialogDescription>
        </DialogHeader>
        {error ? (
          <p className="text-sm text-error-text">{error}</p>
        ) : !preview ? (
          <p className="text-sm text-muted-foreground">Counting rows…</p>
        ) : (
          <div className="flex flex-col gap-3 text-sm">
            <p className="rounded-md border border-error/30 bg-error-subtle px-3 py-2 text-error-text">
              {empty ? "There's nothing to delete." : `Deletes ${preview.deletes.join(", ")}.`}
              {preview.keeps.length > 0 && ` Keeps ${preview.keeps.join(", ")}.`}
            </p>
            <ul className="flex list-disc flex-col gap-1 pl-5 text-muted-foreground">
              {preview.effects.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
            {!empty && (
              <form
                id={formId}
                method="post"
                className="flex flex-col gap-1.5"
                onSubmit={(e) => {
                  e.preventDefault();
                  submit();
                }}
              >
                <Label htmlFor={inputId}>Type {DELETE_ALL_PHRASE} to confirm</Label>
                <Input id={inputId} autoComplete="off" value={phrase} onChange={(e) => setPhrase(e.target.value)} />
              </form>
            )}
          </div>
        )}
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="ghost">Cancel</Button>
          </DialogClose>
          {!empty && !error && (
            <Button type="submit" form={formId} variant="destructive" disabled={!ready || pending}>
              {pending ? "Deleting…" : "Delete All"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
