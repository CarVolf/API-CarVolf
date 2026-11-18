import * as React from "react"
import { Input as InputPrimitive } from "@base-ui/react/input"
import { cn } from "@/lib/utils"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(
        "h-10 w-full min-w-0 rounded-control hairline border-ui-border-field bg-ui-bg-field px-3.5 txt-compact-medium text-ui-fg-base transition-colors duration-[120ms] ease-standard outline-none placeholder:text-ui-fg-muted hover:bg-ui-bg-field-hover focus-visible:border-ui-border-interactive focus-visible:bg-ui-bg-base disabled:cursor-not-allowed disabled:opacity-40 aria-invalid:border-ui-border-error file:inline-flex file:h-6 file:border-0 file:bg-transparent file:txt-compact-small-plus file:text-ui-fg-base",
        className
      )}
      {...props}
    />
  )
}

export { Input }
