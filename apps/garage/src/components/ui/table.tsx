"use client"

import * as React from "react"
import { cn } from "@/lib/utils"
import { ScrollRegion } from "@/components/ui/scroll-region"

/**
 * Wide tables scroll inside a labelled, keyboard-focusable region while they overflow
 * (ScrollRegion); pass `label` (e.g. "Recent transactions").
 */
function Table({
  className,
  label,
  containerClassName,
  ...props
}: React.ComponentProps<"table"> & { label?: string; containerClassName?: string }) {
  return (
    <ScrollRegion label={label ?? props["aria-label"] ?? "Table"} className={cn("cn-table-container", containerClassName)}>
      <table
        data-slot="table"
        className={cn("cn-table", className)}
        {...props}
      />
    </ScrollRegion>
  )
}

function TableHeader({ className, ...props }: React.ComponentProps<"thead">) {
  return (
    <thead
      data-slot="table-header"
      className={cn("cn-table-header", className)}
      {...props}
    />
  )
}

function TableBody({ className, ...props }: React.ComponentProps<"tbody">) {
  return (
    <tbody
      data-slot="table-body"
      className={cn("cn-table-body", className)}
      {...props}
    />
  )
}

function TableFooter({ className, ...props }: React.ComponentProps<"tfoot">) {
  return (
    <tfoot
      data-slot="table-footer"
      className={cn("cn-table-footer", className)}
      {...props}
    />
  )
}

function TableRow({ className, ...props }: React.ComponentProps<"tr">) {
  return (
    <tr
      data-slot="table-row"
      className={cn("cn-table-row has-aria-expanded:bg-muted/50", className)}
      {...props}
    />
  )
}

function TableHead({ className, ...props }: React.ComponentProps<"th">) {
  return (
    <th
      data-slot="table-head"
      className={cn("cn-table-head", className)}
      {...props}
    />
  )
}

function TableCell({ className, ...props }: React.ComponentProps<"td">) {
  return (
    <td
      data-slot="table-cell"
      className={cn("cn-table-cell", className)}
      {...props}
    />
  )
}

function TableCaption({
  className,
  ...props
}: React.ComponentProps<"caption">) {
  return (
    <caption
      data-slot="table-caption"
      className={cn("cn-table-caption", className)}
      {...props}
    />
  )
}

export {
  Table,
  TableHeader,
  TableBody,
  TableFooter,
  TableHead,
  TableRow,
  TableCell,
  TableCaption,
}
