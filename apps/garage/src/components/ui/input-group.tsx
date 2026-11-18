"use client"

import * as React from "react"
import { Input as InputPrimitive } from "@base-ui/react/input"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

import { Button } from "@/components/ui/button"

/**
 * A field with addons (icons, text, 32px buttons) inside one border. The group draws the
 * field exactly like `Input` (40px, field fill, field hairline, blue border and white fill on
 * focus); the inner control is borderless so there is only ever one outline.
 */
function InputGroup({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="input-group"
      role="group"
      className={cn(
        "group/input-group relative flex h-10 w-full min-w-0 items-center rounded-control hairline border-ui-border-field bg-ui-bg-field text-ui-fg-base transition-colors duration-[120ms] ease-standard hover:bg-ui-bg-field-hover",
        "has-[[data-slot=input-group-control]:focus-visible]:border-ui-border-interactive has-[[data-slot=input-group-control]:focus-visible]:bg-ui-bg-base",
        "has-[[data-slot=input-group-control][aria-invalid=true]]:border-ui-border-error",
        "has-[[data-slot=input-group-control]:disabled]:cursor-not-allowed has-[[data-slot=input-group-control]:disabled]:opacity-40",
        "has-[>textarea]:h-auto has-[>[data-align=block-end]]:h-auto has-[>[data-align=block-end]]:flex-col has-[>[data-align=block-start]]:h-auto has-[>[data-align=block-start]]:flex-col",
        "has-[>[data-align=inline-end]]:[&>input]:pr-1 has-[>[data-align=inline-start]]:[&>input]:pl-1",
        className
      )}
      {...props}
    />
  )
}

const inputGroupAddonVariants = cva(
  "flex h-auto cursor-text items-center justify-center gap-1 txt-compact-medium text-ui-fg-muted select-none [&>svg:not([class*='size-'])]:size-4 [&>svg]:text-ui-fg-icon",
  {
    variants: {
      align: {
        // 4px from the edge, so a 32px button sits concentric in the 40px field.
        "inline-start": "order-first pl-3.5 has-[>button]:pl-1",
        "inline-end": "order-last pr-3.5 has-[>button]:pr-1",
        "block-start": "order-first w-full justify-start px-3.5 pt-2.5",
        "block-end": "order-last w-full justify-start px-3.5 pb-2.5",
      },
    },
    defaultVariants: {
      align: "inline-start",
    },
  }
)

function InputGroupAddon({
  className,
  align = "inline-start",
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof inputGroupAddonVariants>) {
  return (
    <div
      role="group"
      data-slot="input-group-addon"
      data-align={align}
      className={cn(inputGroupAddonVariants({ align }), className)}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest("button")) {
          return
        }
        e.currentTarget.parentElement?.querySelector("input")?.focus()
      }}
      {...props}
    />
  )
}

/** Buttons inside a field: 32px (`small` / `icon-small`), the smallest target the spec allows. */
function InputGroupButton({
  className,
  type = "button",
  variant = "transparent",
  size = "icon-small",
  ...props
}: Omit<React.ComponentProps<typeof Button>, "size" | "type"> & {
  size?: "small" | "icon-small"
  type?: "button" | "submit" | "reset"
}) {
  return (
    <Button
      type={type}
      data-size={size}
      variant={variant}
      size={size}
      className={cn("rounded-inner", className)}
      {...props}
    />
  )
}

function InputGroupText({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "flex items-center gap-2 txt-compact-medium text-ui-fg-muted [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4",
        className
      )}
      {...props}
    />
  )
}

const controlClass =
  "min-w-0 flex-1 bg-transparent px-3.5 txt-compact-medium text-ui-fg-base outline-none placeholder:text-ui-fg-muted disabled:cursor-not-allowed"

function InputGroupInput({
  className,
  ...props
}: React.ComponentProps<"input">) {
  return (
    <InputPrimitive
      data-slot="input-group-control"
      className={cn("h-full", controlClass, className)}
      {...props}
    />
  )
}

function InputGroupTextarea({
  className,
  ...props
}: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="input-group-control"
      className={cn("field-sizing-content min-h-16 resize-none py-2.5", controlClass, className)}
      {...props}
    />
  )
}

export {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupText,
  InputGroupInput,
  InputGroupTextarea,
}
