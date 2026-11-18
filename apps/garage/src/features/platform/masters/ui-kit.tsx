"use client";

import { useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { FieldValues, Path, UseFormSetError } from "react-hook-form";
import { toast } from "sonner";
import { Pencil, Trash2 } from "lucide-react";
import { ComboboxInput, type Option } from "@/components/forms/fields";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { ActionResult } from "@/lib/action";
import { useKept } from "@/components/ui/presence-for";

/** Edit and delete at the end of a row. Delete is left out when the caller passes no handler. */
export function RowActions({ label, onEdit, onDelete }: { label: string; onEdit?: () => void; onDelete?: () => void }) {
  return (
    <div className="flex justify-end gap-0.5 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
      {onEdit && (
        <Button size="icon-small" variant="transparent" aria-label={`Edit ${label}`} onClick={onEdit}>
          <Pencil />
        </Button>
      )}
      {onDelete && (
        <Button size="icon-small" variant="transparent" aria-label={`Delete ${label}`} onClick={onDelete}>
          <Trash2 />
        </Button>
      )}
    </div>
  );
}

/** Confirm a delete that names the object; the server re-checks that nothing uses it. */
export function DeleteDialog({
  target,
  noun,
  description,
  onClose,
  action,
}: {
  target: { id: string; label: string } | null;
  noun: string;
  description: string;
  onClose: () => void;
  action: (id: string) => Promise<ActionResult>;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  // Keep the name on screen while the dialog fades out after `target` is cleared.
  const shown = useKept(target);
  return (
    <Dialog open={Boolean(target)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            Delete {noun} {shown?.label}?
          </DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button variant="transparent" />}>Cancel</DialogClose>
          <Button
            variant="danger"
            disabled={pending}
            onClick={() =>
              target &&
              startTransition(async () => {
                const r = await action(target.id);
                if (!r.ok) {
                  toast.error(r.message);
                  return;
                }
                toast.success(r.message ?? "Deleted.");
                onClose();
                router.refresh();
              })
            }
          >
            {pending ? "Deleting…" : `Delete ${noun.replace(/\b\w/g, (c) => c.toUpperCase())}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Dialog shell for a master form. The form posts (method="post") so nothing lands in the URL before hydration. */
export function FormDialog({
  title,
  description,
  formId,
  submitLabel,
  pending,
  open,
  onClose,
  onSubmit,
  children,
  wide,
}: {
  title: string;
  description?: string;
  formId: string;
  submitLabel: string;
  pending: boolean;
  /** From the caller's <Presence>, so the dialog animates in and out. */
  open: boolean;
  onClose: () => void;
  onSubmit: React.FormEventHandler<HTMLFormElement>;
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className={wide ? "sm:max-w-xl" : "sm:max-w-md"}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <form id={formId} method="post" onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
          {children}
        </form>
        <DialogFooter>
          <DialogClose render={<Button variant="transparent" />}>Cancel</DialogClose>
          <Button type="submit" form={formId} disabled={pending}>
            {pending ? "Saving…" : submitLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Runs a save action: field errors go back onto the form, success toasts, closes and refreshes. */
export function useSave<T extends FieldValues, R>(setError: UseFormSetError<T>, onDone: () => void) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const run = (call: () => Promise<ActionResult<R>>) =>
    startTransition(async () => {
      const result = await call();
      if (!result.ok) {
        for (const [field, messages] of Object.entries(result.fieldErrors ?? {})) setError(field as Path<T>, { message: messages[0] });
        toast.error(result.message);
        return;
      }
      toast.success(result.message ?? "Saved.");
      onDone();
      router.refresh();
    });
  return { pending, run };
}

/** Searchable filter bound to one query param; clears `resets` params (e.g. model when the make changes). */
export function UrlComboboxFilter({ param, label, options, resets = [] }: { param: string; label: string; options: Option[]; resets?: string[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  return (
    <div className="w-56">
      <ComboboxInput
        aria-label={label}
        placeholder={`${label}: All`}
        value={params.get(param) ?? ""}
        options={options}
        onChange={(value) => {
          const next = new URLSearchParams(params);
          if (value) next.set(param, value);
          else next.delete(param);
          for (const r of resets) next.delete(r);
          next.delete("page");
          router.replace(`${pathname}?${next.toString()}`, { scroll: false });
        }}
      />
    </div>
  );
}

/** Local open/close state for "add" and "edit" dialogs keyed by row. */
export function useEditing<T>() {
  const [editing, setEditing] = useState<T | "new" | null>(null);
  const [removing, setRemoving] = useState<{ id: string; label: string } | null>(null);
  return { editing, setEditing, removing, setRemoving };
}
