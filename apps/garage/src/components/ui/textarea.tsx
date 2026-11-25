import * as React from "react"
import { cn } from "@/lib/utils"
import { capitalizeFirst, shouldCapitalize } from "./capitalize"

function Textarea({ className, onChange, ...props }: React.ComponentProps<"textarea">) {
  const cap = shouldCapitalize({ autoComplete: props.autoComplete, autoCapitalize: props.autoCapitalize, className, readOnly: props.readOnly })
  return (
    <textarea
      data-slot="textarea"
      autoCapitalize={cap ? "words" : undefined}
      onChange={
        cap
          ? (e) => {
              capitalizeFirst(e.currentTarget)
              onChange?.(e)
            }
          : onChange
      }
      className={cn(
        "cn-textarea flex field-sizing-content min-h-16 w-full outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
      {...props}
    />
  )
}

export { Textarea }
