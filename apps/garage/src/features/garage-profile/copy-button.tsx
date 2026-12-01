"use client";

import { toast } from "sonner";
import { Copy } from "lucide-react";
import { Button } from "@bms-carvolf/ui/button";

/** Copies a short value (UPI ID, link) and confirms with a toast. */
export function CopyButton({ value, label }: { value: string; label: string }) {
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          toast.success(`${label.replace(/^Copy /, "")} copied.`);
        } catch {
          toast.error("Couldn't copy. Select it and copy it manually.");
        }
      }}
    >
      <Copy />
      {label}
    </Button>
  );
}
