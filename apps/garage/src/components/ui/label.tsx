"use client"

import * as React from "react"
import { cn } from "@/lib/utils"
import { Label as LabelPrimitive } from "radix-ui"

/** Controls a label click should still flip: checkboxes, radios and switches. */
function isToggle(el: HTMLElement): boolean {
  if (el instanceof HTMLInputElement) return el.type === "checkbox" || el.type === "radio"
  return ["checkbox", "radio", "switch"].includes(el.getAttribute("role") ?? "")
}

/**
 * Field label. Clicking the text of a text field's or select's label leaves focus where it is,
 * so the label can be selected and copied; screen readers still announce it with the field.
 * Labels of checkboxes, radios and switches still toggle them.
 */
function Label({
  className,
  onClick,
  ...props
}: React.ComponentProps<typeof LabelPrimitive.Root>) {
  return (
    <LabelPrimitive.Root
      data-slot="label"
      className={cn(
        "cn-label flex items-center group-data-[disabled=true]:pointer-events-none peer-disabled:cursor-not-allowed",
        className
      )}
      onClick={(event) => {
        onClick?.(event)
        if (event.defaultPrevented) return
        const control = event.currentTarget.control
        // A click on a control nested inside the label is that control's own click.
        if (control && !control.contains(event.target as Node) && !isToggle(control)) event.preventDefault()
      }}
      {...props}
    />
  )
}

export { Label }
