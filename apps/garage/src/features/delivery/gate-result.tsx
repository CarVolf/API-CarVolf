import { CircleCheck, OctagonX } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * The gate's answer, impossible to misread: green "Release the vehicle" or red "Do not release
 * the vehicle." with the reason. Announced to screen readers as it appears.
 */
export function GateResult({ released, title, detail, size = "base" }: { released: boolean; title?: string; detail?: string | null; size?: "base" | "large" }) {
  const Icon = released ? CircleCheck : OctagonX;
  return (
    <div
      role={released ? "status" : "alert"}
      aria-live={released ? "polite" : "assertive"}
      className={cn(
        "flex items-start gap-3 rounded-card hairline",
        released ? "border-ui-tag-green-border bg-ui-tag-green-bg text-ui-tag-green-text" : "border-ui-tag-red-border bg-ui-tag-red-bg text-ui-tag-red-text",
        size === "large" ? "p-6" : "p-4",
      )}
    >
      <Icon className={cn("shrink-0", size === "large" ? "size-10" : "size-6", released ? "text-ui-tag-green-icon" : "text-ui-tag-red-icon")} aria-hidden />
      <div className="min-w-0">
        <p className={size === "large" ? "h1-core" : "txt-compact-large-plus"}>{title ?? (released ? "Release the vehicle" : "Do not release the vehicle.")}</p>
        {detail && <p className={cn("mt-1", size === "large" ? "txt-large" : "txt-compact-medium")}>{detail}</p>}
      </div>
    </div>
  );
}
