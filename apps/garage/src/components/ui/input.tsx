"use client";

import * as React from "react"
import { EyeIcon, EyeOffIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import { capitalizeFirst, shouldCapitalize } from "./capitalize"

const inputClassName =
  "cn-input w-full min-w-0 outline-none file:inline-flex file:border-0 file:bg-transparent file:text-foreground placeholder:text-muted-foreground disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  // Ghost-UI: password inputs get a show/hide (eye) button.
  const [revealed, setRevealed] = React.useState(false)
  if (type === "password") {
    return (
      <div data-slot="input-password" className="relative w-full min-w-0">
        <input
          type={revealed ? "text" : "password"}
          data-slot="input"
          className={cn(inputClassName, "pr-10", className)}
          {...props}
        />
        <button
          type="button"
          data-slot="input-password-toggle"
          onClick={() => setRevealed((r) => !r)}
          disabled={props.disabled}
          aria-label={revealed ? "Hide password" : "Show password"}
          aria-pressed={revealed}
          aria-controls={props.id}
          className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-lg text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4"
        >
          {revealed ? <EyeOffIcon aria-hidden="true" /> : <EyeIcon aria-hidden="true" />}
        </button>
      </div>
    )
  }
  // First letter capital as people type, except where a capital would be wrong (see capitalize.ts).
  const cap = shouldCapitalize({ type, inputMode: props.inputMode, autoComplete: props.autoComplete, autoCapitalize: props.autoCapitalize, className, readOnly: props.readOnly })
  const { onChange } = props
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(inputClassName, className)}
      autoCapitalize={cap ? "words" : undefined}
      {...props}
      onChange={
        cap
          ? (e) => {
              capitalizeFirst(e.currentTarget)
              onChange?.(e)
            }
          : onChange
      }
    />
  )
}

export { Input }
