"use client";

import { useId } from "react";
import { Label } from "@bms-carvolf/ui/label";
import { cn } from "@bms-carvolf/ui/utils";

/**
 * Label above, control, one line of help or error below, wired for screen readers.
 * The child receives id/aria props through the render function.
 */
export function FormField({
  label,
  required,
  help,
  error,
  className,
  hideLabel,
  children,
}: {
  label: string;
  /** Keep the label for screen readers only (repeated rows under one heading). */
  hideLabel?: boolean;
  required?: boolean;
  help?: string;
  error?: string;
  className?: string;
  children: (props: { id: string; "aria-invalid"?: true; "aria-describedby"?: string; required?: boolean }) => React.ReactNode;
}) {
  const id = useId();
  const describedBy = error ? `${id}-error` : help ? `${id}-help` : undefined;
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <Label htmlFor={id} className={hideLabel ? "sr-only" : undefined}>
        {label}
        {required && <span className="text-destructive" aria-hidden>*</span>}
      </Label>
      {children({ id, "aria-invalid": error ? true : undefined, "aria-describedby": describedBy, required })}
      {error ? (
        <p id={`${id}-error`} className="text-sm text-destructive">{error}</p>
      ) : help ? (
        <p id={`${id}-help`} className="text-sm text-muted-foreground">{help}</p>
      ) : null}
    </div>
  );
}
