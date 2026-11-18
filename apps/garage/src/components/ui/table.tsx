"use client"

import * as React from "react"
import { cn } from "@/lib/utils"
import { ScrollRegion } from "@/components/ui/scroll-region"

/**
 * Static table on the DataTable spec (design-system.md → Tables): header
 * `txt-compact-small-plus text-ui-fg-subtle`, 48px rows in `txt-compact-medium`, hairlines
 * between rows, `px-4 py-3` cells so the first column lines up with a card's 16px padding.
 * Wide tables scroll inside a labelled, focusable region; pass `label` (or a caption).
 * Use `DataTable` for URL-driven lists; use these for small fixed tables inside cards.
 */
function Table({
  className,
  label,
  containerClassName,
  ...props
}: React.ComponentProps<"table"> & {
  /** Names the scroll region for screen readers (e.g. "Recent transactions"). */
  label?: string
  containerClassName?: string
}) {
  return (
    <ScrollRegion label={label ?? props["aria-label"] ?? "Table"} className={containerClassName}>
      <table
        data-slot="table"
        className={cn("w-full caption-bottom txt-compact-medium text-ui-fg-base", className)}
        {...props}
      />
    </ScrollRegion>
  )
}

function TableHeader({ className, ...props }: React.ComponentProps<"thead">) {
  return (
    <thead
      data-slot="table-header"
      className={cn("text-left text-ui-fg-subtle", className)}
      {...props}
    />
  )
}

function TableBody({ className, ...props }: React.ComponentProps<"tbody">) {
  return (
    <tbody
      data-slot="table-body"
      className={cn("[&_tr:last-child]:border-b-0", className)}
      {...props}
    />
  )
}

function TableFooter({ className, ...props }: React.ComponentProps<"tfoot">) {
  return (
    <tfoot
      data-slot="table-footer"
      className={cn(
        "hairline-t border-ui-border-base txt-compact-medium-plus [&>tr]:last:border-b-0",
        className
      )}
      {...props}
    />
  )
}

function TableRow({ className, ...props }: React.ComponentProps<"tr">) {
  return (
    <tr
      data-slot="table-row"
      className={cn(
        "hairline-b border-ui-border-base [tbody_&]:hover:bg-ui-bg-base-hover has-aria-expanded:bg-ui-bg-base-hover data-[state=selected]:bg-ui-bg-highlight",
        className
      )}
      {...props}
    />
  )
}

function TableHead({ className, ...props }: React.ComponentProps<"th">) {
  return (
    <th
      data-slot="table-head"
      scope="col"
      className={cn(
        "px-4 py-3 text-left align-middle txt-compact-small-plus whitespace-nowrap text-ui-fg-subtle [&:has([role=checkbox])]:pr-0",
        className
      )}
      {...props}
    />
  )
}

function TableCell({ className, ...props }: React.ComponentProps<"td">) {
  return (
    <td
      data-slot="table-cell"
      className={cn(
        "px-4 py-3 align-middle [&:has([role=checkbox])]:pr-0",
        className
      )}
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
      className={cn("mt-4 txt-compact-small text-ui-fg-muted", className)}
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
