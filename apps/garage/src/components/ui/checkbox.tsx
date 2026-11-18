"use client"

import { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox"
import { cn } from "@/lib/utils"
import { CheckIcon } from "lucide-react"

function Checkbox({ className, ...props }: CheckboxPrimitive.Root.Props) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className={cn(
        "peer relative flex size-4 shrink-0 items-center justify-center rounded-check border border-ui-border-strong bg-ui-bg-base transition-colors group-has-disabled/field:opacity-40 after:absolute after:-inset-x-3 after:-inset-y-2 hover:border-ui-fg-muted disabled:cursor-not-allowed disabled:opacity-40 aria-invalid:border-ui-border-error data-checked:border-ui-bg-interactive data-checked:bg-ui-bg-interactive data-checked:text-ui-fg-on-color data-indeterminate:border-ui-bg-interactive data-indeterminate:bg-ui-bg-interactive data-indeterminate:text-ui-fg-on-color",
        className
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator
        data-slot="checkbox-indicator"
        className="grid place-content-center text-current transition-none [&>svg]:size-3.5"
      >
        <CheckIcon
        />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  )
}

export { Checkbox }
