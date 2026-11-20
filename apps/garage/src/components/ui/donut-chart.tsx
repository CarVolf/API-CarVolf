"use client";

import { useState } from "react";
import Link from "next/link";
import { Cell, Pie, PieChart } from "recharts";
import { ChartContainer, type ChartConfig } from "@/components/ui/chart";
import { useChartMotion } from "@/components/ui/chart-motion";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

export type DonutSlice = {
  key: string;
  label: string;
  value: number;
  /** A CSS colour token, e.g. "var(--chart-1)" or a status tag colour. */
  color: string;
  /** Makes the legend row a link (e.g. the list filtered to this group). */
  href?: string;
};

/**
 * Part-to-whole for five or fewer groups (docs/design/design-system.md → Charts): a ring with
 * the total in the centre and a legend with each count and share, which is also what screen
 * readers get. The ring sweeps in clockwise from the top (instant under reduced motion);
 * hovering a slice or its legend row lifts that slice and shows its numbers in the centre.
 */
export function DonutChart({ slices, totalLabel, label, empty }: { slices: DonutSlice[]; totalLabel: string; label: string; empty: string }) {
  const motion = useChartMotion();
  const [active, setActive] = useState<string | null>(null);
  const total = slices.reduce((t, s) => t + s.value, 0);
  const drawn = slices.filter((s) => s.value > 0);
  const config = Object.fromEntries(slices.map((s) => [s.key, { label: s.label, color: s.color }])) satisfies ChartConfig;
  const focus = drawn.find((s) => s.key === active);
  const pct = (v: number) => (total ? Math.round((v * 100) / total) : 0);

  return (
    <div className="flex flex-wrap items-center gap-6">
      <div className="relative size-44 shrink-0">
        {total === 0 ? (
          <div aria-hidden className="size-44 rounded-full border-[18px] border-ui-bg-component" />
        ) : (
          <ChartContainer config={config} aria-hidden className="aspect-square size-44">
            <PieChart accessibilityLayer={false}>
              <Pie
                data={drawn}
                dataKey="value"
                nameKey="label"
                rootTabIndex={-1}
                innerRadius={60}
                outerRadius={82}
                paddingAngle={drawn.length > 1 ? 1.5 : 0}
                cornerRadius={4}
                startAngle={90}
                endAngle={-270}
                stroke="var(--color-ui-bg-base)"
                strokeWidth={2}
                onMouseEnter={(_, i) => setActive(drawn[i]?.key ?? null)}
                onMouseLeave={() => setActive(null)}
                {...motion(0)}
              >
                {drawn.map((s) => (
                  <Cell
                    key={s.key}
                    fill={s.color}
                    className="transition-opacity duration-150"
                    opacity={active && active !== s.key ? 0.35 : 1}
                  />
                ))}
              </Pie>
            </PieChart>
          </ChartContainer>
        )}
        <div aria-hidden className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="max-w-24 truncate txt-compact-small text-ui-fg-subtle">{focus ? focus.label : totalLabel}</span>
          <span className="h1-core txt-numeric text-ui-fg-base">{formatNumber(focus ? focus.value : total)}</span>
          {focus && <span className="txt-compact-xsmall txt-numeric text-ui-fg-muted">{pct(focus.value)}%</span>}
        </div>
      </div>
      {total === 0 ? (
        <p className="min-w-40 flex-1 txt-compact-small text-ui-fg-muted">{empty}</p>
      ) : (
        <ul aria-label={label} className="flex min-w-44 flex-1 flex-col gap-1">
          {slices.map((s) => {
            const row = (
              <>
                <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ background: s.color }} />
                <span className="text-ui-fg-base">{s.label}</span>
                <span className="ml-auto txt-numeric text-ui-fg-base">{formatNumber(s.value)}</span>
                <span className="w-10 text-right txt-numeric text-ui-fg-muted">{pct(s.value)}%</span>
              </>
            );
            const cls = cn(
              "flex min-h-8 items-center gap-2.5 rounded-inner px-2 txt-compact-small transition-colors",
              active === s.key && "bg-ui-bg-subtle",
              s.href && "hover:bg-ui-bg-base-hover",
            );
            return (
              <li key={s.key} onMouseEnter={() => s.value > 0 && setActive(s.key)} onMouseLeave={() => setActive(null)}>
                {s.href ? (
                  <Link href={s.href} className={cls}>
                    {row}
                  </Link>
                ) : (
                  <div className={cls}>{row}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
