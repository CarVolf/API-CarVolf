import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

// Medusa-style status tags. Colour carries meaning only; always pair with a text label.
const badgeVariants = cva(
  "inline-flex h-6 w-fit shrink-0 items-center gap-1 overflow-hidden rounded-tag hairline px-2.5 txt-compact-xsmall-plus whitespace-nowrap [&>svg]:pointer-events-none [&>svg]:size-3!",
  {
    variants: {
      color: {
        neutral: "border-ui-tag-neutral-border bg-ui-tag-neutral-bg text-ui-tag-neutral-text [&>svg]:text-ui-tag-neutral-icon",
        green: "border-ui-tag-green-border bg-ui-tag-green-bg text-ui-tag-green-text [&>svg]:text-ui-tag-green-icon",
        orange: "border-ui-tag-orange-border bg-ui-tag-orange-bg text-ui-tag-orange-text [&>svg]:text-ui-tag-orange-icon",
        red: "border-ui-tag-red-border bg-ui-tag-red-bg text-ui-tag-red-text [&>svg]:text-ui-tag-red-icon",
        blue: "border-ui-tag-blue-border bg-ui-tag-blue-bg text-ui-tag-blue-text [&>svg]:text-ui-tag-blue-icon",
        purple: "border-ui-tag-purple-border bg-ui-tag-purple-bg text-ui-tag-purple-text [&>svg]:text-ui-tag-purple-icon",
      },
    },
    defaultVariants: {
      color: "neutral",
    },
  }
)

function Badge({
  className,
  color = "neutral",
  render,
  ...props
}: Omit<useRender.ComponentProps<"span">, "color"> & VariantProps<typeof badgeVariants>) {
  return useRender({
    defaultTagName: "span",
    props: mergeProps<"span">(
      {
        className: cn(badgeVariants({ color }), className),
      },
      props
    ),
    render,
    state: {
      slot: "badge",
      color,
    },
  })
}

export { Badge, badgeVariants }
