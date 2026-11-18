import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Why it's empty, in one sentence, plus the one next action.
 * `size="compact"` is for narrow panels (notification feed, side panels): 24px icon, 13px text, less padding.
 */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  titleAs: Title = "p",
  size = "base",
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: React.ReactNode;
  /** Use a heading when the empty state is the whole page (e.g. no access). */
  titleAs?: "p" | "h1" | "h2";
  size?: "base" | "compact";
}) {
  const compact = size === "compact";
  return (
    <div data-slot="empty-state" className={cn("flex flex-col items-center gap-2 text-center", compact ? "px-4 py-8" : "px-6 py-12")}>
      <Icon className={cn("text-ui-fg-icon", compact ? "size-6" : "size-10")} aria-hidden />
      <Title className={cn("text-ui-fg-base", compact ? "txt-compact-small-plus" : "txt-compact-medium-plus")}>{title}</Title>
      {description && <p className={cn("txt-small text-ui-fg-subtle", compact ? "max-w-64" : "max-w-sm")}>{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
