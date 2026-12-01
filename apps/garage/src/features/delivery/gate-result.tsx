import { CircleCheck, OctagonX } from "lucide-react";
import { cn } from "@bms-carvolf/ui/utils";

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
        "flex items-start gap-3 rounded-xl border",
        released ? "border-success/30 bg-success-subtle text-success-text" : "border-error/30 bg-error-subtle text-error-text",
        size === "large" ? "p-6" : "p-4",
      )}
    >
      <Icon className={cn("shrink-0", size === "large" ? "size-10" : "size-6", released ? "text-success" : "text-error")} aria-hidden />
      <div className="min-w-0">
        <p className={size === "large" ? "text-2xl font-semibold" : "text-base font-medium"}>{title ?? (released ? "Release the vehicle" : "Do not release the vehicle.")}</p>
        {detail && <p className={cn("mt-1", size === "large" ? "text-base" : "text-sm")}>{detail}</p>}
      </div>
    </div>
  );
}
