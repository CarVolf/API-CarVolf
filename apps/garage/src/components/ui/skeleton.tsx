import { cn } from "@/lib/utils"

/** Static placeholder block: `bg-component`, no shimmer (design-system.md → Feedback). */
function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      aria-hidden
      className={cn("rounded-inner bg-ui-bg-component", className)}
      {...props}
    />
  )
}

export { Skeleton }
