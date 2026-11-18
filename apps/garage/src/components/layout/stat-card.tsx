import type { LucideIcon } from "lucide-react";
import { Card, CardAction, CardDescription, CardHeader } from "@/components/ui/card";
import { formatNumber } from "@/lib/format";

/** Headline figures drop zero paise (₹2,82,510 not ₹2,82,510.00); real paise stay. */
function headline(value: number | string): string {
  if (typeof value === "number") return formatNumber(value);
  return value.replace(/^(-?₹[\d,]+)\.00$/, "$1");
}

/**
 * One headline number. Use only where the screen spec asks for stats. The number sizes to the
 * card (container query): 24px when there's room, down to 18px in a narrow card, never clipped.
 */
export function StatCard({ label, value, hint, icon: Icon }: { label: string; value: number | string; hint?: string; icon?: LucideIcon }) {
  const shown = headline(value);
  return (
    <Card size="sm" className="@container">
      <CardHeader>
        <CardDescription>{label}</CardDescription>
        {Icon && (
          <CardAction>
            <Icon aria-hidden className="size-4 text-ui-fg-interactive" />
          </CardAction>
        )}
        {/* Not CardTitle: small cards size their title down, and the number is the point of the card. */}
        <p className="txt-numeric font-semibold text-ui-fg-base [font-size:clamp(1.125rem,12cqi,1.5rem)] leading-8 break-words" title={shown !== value ? String(value) : undefined}>
          {shown}
        </p>
        {hint && <p className="txt-compact-xsmall text-ui-fg-muted">{hint}</p>}
      </CardHeader>
    </Card>
  );
}
