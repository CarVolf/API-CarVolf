"use client";

import * as React from "react"
import type { LucideIcon } from "lucide-react"

import { cn } from "@bms-carvolf/ui/utils"
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldLabel,
  FieldTitle,
} from "@bms-carvolf/ui/field"
import { RadioGroup, RadioGroupItem } from "@bms-carvolf/ui/radio-group"

export interface RadioCardOption {
  value: string
  label: string
  description?: string
  /** Lucide icon component (was a Jin icon-name string in the legacy API). */
  icon?: LucideIcon
  disabled?: boolean
}

export interface RadioCardProps
  extends Omit<
    React.ComponentProps<typeof RadioGroup>,
    "onChange" | "onValueChange" | "children"
  > {
  options: RadioCardOption[]
  value?: string
  onChange?: (value: string) => void
  /** "small": a compact chip, icon and label on one line; the description becomes a tooltip. */
  size?: "default" | "small"
}

/**
 * Large selectable option tiles (Figma "Radio Card", "Payment Mode"). Use for payment method,
 * service type, pickup choice. A real radio group: arrow keys move the selection.
 */
export function RadioCard({ options, value, onChange, className, size = "default", ...props }: RadioCardProps) {
  const small = size === "small"
  const baseId = React.useId()

  return (
    <RadioGroup
      data-slot="radio-card"
      value={value}
      onValueChange={onChange}
      className={cn("gap-2.5", className)}
      {...props}
    >
      {options.map((option) => {
        const id = `${baseId}-${option.value}`
        const Icon = option.icon
        return (
          <FieldLabel
            key={option.value}
            htmlFor={id}
            className={cn("w-full rounded-lg", small && "w-auto has-[>[data-slot=field]]:w-auto")}
            title={small ? option.description : undefined}
          >
            <Field orientation="horizontal" data-disabled={option.disabled || undefined} className={cn("items-center", small ? "gap-2 px-3! py-2!" : "p-3.5!")}>
              {Icon && (
                <Icon
                  className={cn("shrink-0 text-muted-foreground group-has-data-[state=checked]/field-label:text-primary", small ? "size-4" : "size-5")}
                  aria-hidden
                />
              )}
              <FieldContent className={cn(small && "min-w-0")}>
                <FieldTitle className={cn(small && "text-sm leading-tight font-medium")}>{option.label}</FieldTitle>
                {option.description && !small && (
                  <FieldDescription>{option.description}</FieldDescription>
                )}
              </FieldContent>
              <RadioGroupItem value={option.value} id={id} disabled={option.disabled} />
            </Field>
          </FieldLabel>
        )
      })}
    </RadioGroup>
  )
}
