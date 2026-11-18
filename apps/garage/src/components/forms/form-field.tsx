"use client";

import { useId } from "react";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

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
  children,
}: {
  label: string;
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
      <Label htmlFor={id}>
        {label}
        {required && <span className="text-ui-fg-error" aria-hidden>*</span>}
      </Label>
      {children({ id, "aria-invalid": error ? true : undefined, "aria-describedby": describedBy, required })}
      {error ? (
        <p id={`${id}-error`} className="txt-compact-small text-ui-fg-error">{error}</p>
      ) : help ? (
        <p id={`${id}-help`} className="txt-compact-small text-ui-fg-muted">{help}</p>
      ) : null}
    </div>
  );
}
