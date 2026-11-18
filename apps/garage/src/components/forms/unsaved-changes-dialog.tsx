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
      <DialogContent initialFocus={keepRef} showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button ref={keepRef} variant="secondary" onClick={() => onAnswer(false)}>
            Keep Editing
          </Button>
          <Button variant="danger" onClick={() => onAnswer(true)}>
            Discard Changes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
