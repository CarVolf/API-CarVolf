import * as React from "react"
import { cn } from "@/lib/utils"

/** Multi-line field, styled exactly like `Input` (fill, field hairline, padding, type, focus). */
function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "flex field-sizing-content min-h-16 w-full min-w-0 rounded-control hairline border-ui-border-field bg-ui-bg-field px-3.5 py-2.5 txt-compact-medium text-ui-fg-base transition-colors duration-[120ms] ease-standard outline-none placeholder:text-ui-fg-muted hover:bg-ui-bg-field-hover focus-visible:border-ui-border-interactive focus-visible:bg-ui-bg-base disabled:cursor-not-allowed disabled:opacity-40 aria-invalid:border-ui-border-error",
        className
      )}
      {...props}
    />
  )
}

export { Textarea }
