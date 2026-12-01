"use client";

import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type Props = {
  open: boolean;
  onAnswer: (discard: boolean) => void;
  title?: string;
  description?: string;
};

/** The confirm step behind `useUnsavedChanges`. Keep Editing has focus, so Enter keeps the work. */
export function UnsavedChangesDialog({ open, onAnswer, title = "Discard changes?", description = "You have unsaved changes on this page." }: Props) {
  const keepRef = useRef<HTMLButtonElement>(null);
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onAnswer(false)}>
      <DialogContent
        showCloseButton={false}
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          keepRef.current?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button ref={keepRef} variant="outline" onClick={() => onAnswer(false)}>
            Keep Editing
          </Button>
          <Button variant="destructive" onClick={() => onAnswer(true)}>
            Discard Changes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
