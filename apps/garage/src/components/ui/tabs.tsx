"use client"

import { Tabs as TabsPrimitive } from "@base-ui/react/tabs"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"
import { segmentedItem, segmentedPill, segmentedTrack } from "@/components/ui/segmented"
import { useSegmentedTrack } from "@/components/ui/use-segmented-track"

function Tabs({
  className,
  orientation = "horizontal",
  ...props
}: TabsPrimitive.Root.Props) {
  return (
    <TabsPrimitive.Root
      data-slot="tabs"
      data-orientation={orientation}
      className={cn(
        "group/tabs flex gap-2 data-horizontal:flex-col",
        className
      )}
      {...props}
    />
  )
}

const tabsListVariants = cva("group/tabs-list", {
  variants: {
    variant: {
      // The standard tab switcher (src/components/ui/segmented.ts), same as RouteTabs/QueryTabs.
      default: segmentedTrack,
      // Underline tabs, kept for dense in-card use; prefer the default.
      line: "inline-flex w-fit items-center gap-6 bg-transparent",
    },
  },
  defaultVariants: {
    variant: "default",
  },
})

function TabsList({
  className,
  variant = "default",
  style,
  children,
  ...props
}: TabsPrimitive.List.Props & VariantProps<typeof tabsListVariants>) {
  // Sliding pill, active tab kept in view, edge fade when the track is wider than its column.
  const pill = variant === "default"
  const { ref: trackRef, style: trackStyle } = useSegmentedTrack<HTMLDivElement>({ pill })
  return (
    <TabsPrimitive.List
      ref={trackRef}
      data-slot="tabs-list"
      data-variant={variant}
      className={cn(tabsListVariants({ variant }), className)}
      style={typeof style === "function" ? style : { ...trackStyle, ...style }}
      {...props}
    >
      {pill && <span aria-hidden data-slot="segmented-pill" className={segmentedPill} />}
      {children}
    </TabsPrimitive.List>
  )
}

function TabsTrigger({ className, ...props }: TabsPrimitive.Tab.Props) {
  return (
    <TabsPrimitive.Tab
      data-slot="tabs-trigger"
      className={cn(
        segmentedItem,
        "group-data-[variant=default]/tabs-list:data-active:bg-ui-bg-base group-data-[variant=default]/tabs-list:data-active:text-ui-fg-base group-data-[variant=default]/tabs-list:data-active:border-ui-border-base group-data-[variant=default]/tabs-list:data-active:hairline",
        "group-data-[variant=line]/tabs-list:h-10 group-data-[variant=line]/tabs-list:rounded-none group-data-[variant=line]/tabs-list:px-0 group-data-[variant=line]/tabs-list:data-active:text-ui-fg-base group-data-[variant=line]/tabs-list:data-active:shadow-[inset_0_-2px_0_var(--color-ui-fg-interactive)]",
        className
      )}
      {...props}
    />
  )
}

function TabsContent({ className, ...props }: TabsPrimitive.Panel.Props) {
  return (
    <TabsPrimitive.Panel
      data-slot="tabs-content"
      className={cn("flex-1 txt-compact-medium outline-none", className)}
      {...props}
    />
  )
}

export { Tabs, TabsList, TabsTrigger, TabsContent, tabsListVariants }
