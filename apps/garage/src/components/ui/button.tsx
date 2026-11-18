import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

// Medusa variant names, CarVolf blue primary. Hover darkens one step; press never scales.
const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-control font-medium whitespace-nowrap transition-colors duration-[120ms] ease-standard select-none disabled:pointer-events-none disabled:opacity-40 aria-invalid:border-ui-border-error [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        primary:
          "bg-ui-bg-interactive text-ui-fg-on-color hover:bg-ui-bg-interactive-hover",
        secondary:
          "hairline border-ui-border-strong bg-ui-button-neutral text-ui-fg-base hover:bg-ui-button-neutral-hover active:bg-ui-button-neutral-pressed aria-expanded:bg-ui-button-neutral-hover",
        inverted:
          "bg-ui-button-inverted text-ui-fg-on-inverted hover:bg-ui-button-inverted-hover",
        transparent:
          "text-ui-fg-subtle hover:bg-ui-button-transparent-hover hover:text-ui-fg-base aria-expanded:bg-ui-button-transparent-hover",
        danger:
          "bg-ui-button-danger text-ui-fg-on-color hover:bg-ui-button-danger-hover",
        link: "rounded-none px-0 text-ui-fg-interactive underline-offset-4 hover:text-ui-fg-interactive-hover hover:underline",
      },
      size: {
        small: "h-8 gap-1.5 px-3 txt-compact-small-plus [&_svg:not([class*='size-'])]:size-3.5",
        base: "h-10 gap-2 px-4 txt-compact-medium-plus",
        large: "h-12 gap-2 rounded-control-lg px-6 txt-compact-large-plus [&_svg:not([class*='size-'])]:size-5",
        icon: "size-10",
        "icon-small": "size-8",
        "icon-large": "size-12 rounded-control-lg",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "base",
    },
  }
)

function Button({
  className,
  variant = "primary",
  size = "base",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
