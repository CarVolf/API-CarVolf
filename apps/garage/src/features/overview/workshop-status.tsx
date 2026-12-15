"use client";

import { Cell, Pie, PieChart } from "recharts";
import { ChartContainer, type ChartConfig } from "@bms-carvolf/ui/chart";
import { useChartMotion } from "@bms-carvolf/ui/chart-motion";
import { formatNumber } from "@bms-carvolf/utils/format";
import type { WorkshopStage } from "@bms-carvolf/core/features/overview/queries";

/**
 * Four groups a front desk thinks in (a donut stays readable at ≤ 5 slices), in journey order.
 * Waiting = inspection or estimate, i.e. the customer or advisor still has to decide.
 */
const GROUPS = [
  { key: "checked_in", label: "Checked In", color: "var(--color-input)", stages: ["checked_in"] },
  { key: "waiting", label: "Waiting", color: "var(--color-warning)", stages: ["inspection", "estimate"] },
  { key: "in_progress", label: "In Progress", color: "var(--chart-1)", stages: ["in_service", "quality_check"] },
  { key: "ready", label: "Ready for Delivery", color: "var(--color-success)", stages: ["ready_for_delivery"] },
] as const satisfies readonly { key: string; label: string; color: string; stages: readonly WorkshopStage[] }[];

const config = Object.fromEntries(GROUPS.map((g) => [g.key, { label: g.label, color: g.color }])) satisfies ChartConfig;

/**
 * Vehicles in the workshop: a donut with the total in the middle, a legend with counts (what
 * screen readers get), and two tiles for the numbers people ask about most. The ring sweeps in
 * clockwise from the top; instant under reduced motion.
 */
export function WorkshopStatus({ stages }: { stages: { stage: WorkshopStage; n: number }[] }) {
  const chartMotion = useChartMotion();
  const count = (list: readonly WorkshopStage[]) => stages.filter((s) => list.includes(s.stage)).reduce((t, s) => t + s.n, 0);
  const groups = GROUPS.map((g) => ({ ...g, n: count(g.stages) }));
  const total = groups.reduce((t, g) => t + g.n, 0);
  const ready = groups.find((g) => g.key === "ready")!.n;
  const slices = groups.filter((g) => g.n > 0);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-6">
        <div className="relative size-40 shrink-0">
          <ChartContainer config={config} aria-hidden className="aspect-square size-40">
            <PieChart accessibilityLayer={false}>
              <Pie
                data={slices}
                dataKey="n"
                rootTabIndex={-1}
                nameKey="label"
                innerRadius={54}
                outerRadius={76}
                startAngle={90}
                endAngle={-270}
                stroke="var(--color-card)"
                strokeWidth={2}
                {...chartMotion(0)}
              >
                {slices.map((g) => (
                  <Cell key={g.key} fill={g.color} />
                ))}
              </Pie>
            </PieChart>
          </ChartContainer>
          <div aria-hidden className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-sm text-muted-foreground">Total Jobs</span>
            <span className="text-2xl font-semibold tabular-nums text-foreground">{formatNumber(total)}</span>
          </div>
        </div>
        <ul aria-label="Vehicles in the workshop by stage" className="flex min-w-40 flex-1 flex-col gap-3">
          {groups.map((g) => (
            <li key={g.key} className="flex items-center gap-2.5 text-sm">
              <span aria-hidden className="size-2.5 shrink-0 rounded-md" style={{ background: g.color }} />
              <span className="text-foreground">{g.label}</span>
              <span className="ml-auto tabular-nums text-muted-foreground">{formatNumber(g.n)}</span>
            </li>
          ))}
        </ul>
      </div>
      <dl className="grid grid-cols-2 rounded-xl border border-border">
        <div className="flex flex-col-reverse px-4 py-3">
          <dt className="mt-0.5 text-sm text-muted-foreground">Vehicles in Workshop</dt>
          <dd className="text-lg font-semibold tabular-nums text-foreground">{formatNumber(total)}</dd>
        </div>
        <div className="border-l border-border flex flex-col-reverse px-4 py-3">
          <dt className="mt-0.5 text-sm text-muted-foreground">Ready for Delivery</dt>
          <dd className="text-lg font-semibold tabular-nums text-foreground">{formatNumber(ready)}</dd>
        </div>
      </dl>
    </div>
  );
}
