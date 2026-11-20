"use client";

import { Bar, BarChart, Cell, LabelList, XAxis } from "recharts";
import { ChartContainer, ChartTooltip, type ChartConfig } from "@/components/ui/chart";
import { useChartMotion } from "@/components/ui/chart-motion";
import { formatINR, formatNumber } from "@/lib/format";

/** Values in Indian units: ₹950, ₹12K, ₹1.2L, ₹3.4Cr (rupees in, not paise). */
export function compactINR(rupees: number): string {
  const trim = (n: number) => n.toFixed(1).replace(/\.0$/, "");
  if (rupees >= 1e7) return `₹${trim(rupees / 1e7)}Cr`;
  if (rupees >= 1e5) return `₹${trim(rupees / 1e5)}L`;
  if (rupees >= 1e3) return `₹${trim(rupees / 1e3)}K`;
  return `₹${Math.round(rupees)}`;
}

/** One period on the chart. Money in rupees (not paise). */
export type TrendPoint = {
  key: string;
  /** Axis label, e.g. "Nov". */
  short: string;
  /** Tooltip and table label, e.g. "Nov 2026". */
  long: string;
  value: number;
  /** Extra rows shown in the tooltip and the hidden table, e.g. Collected. */
  details?: { label: string; value: number }[];
};

const config = { value: { label: "Value", color: "var(--chart-1)" } } satisfies ChartConfig;

/** `inr`: rupees (the default, ₹12K above bars); `count`: plain numbers (garages, jobs). */
export type TrendFormat = "inr" | "count";
const full = (format: TrendFormat) => (format === "count" ? formatNumber : formatINR);
const compact = (format: TrendFormat) => (format === "count" ? formatNumber : compactINR);

type TipProps = { active?: boolean; payload?: readonly { payload?: TrendPoint }[]; valueLabel: string; format: TrendFormat };
function Tip({ active, payload, valueLabel, format }: TipProps) {
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;
  return (
    <div className="grid min-w-40 gap-1.5 rounded-inner hairline border-ui-border-base bg-ui-bg-component px-3 py-2 txt-compact-xsmall shadow-elevation-flyout">
      <p className="txt-compact-xsmall-plus text-ui-fg-base">{row.long}</p>
      {[{ label: valueLabel, value: row.value }, ...(row.details ?? [])].map((d) => (
        <div key={d.label} className="flex items-center gap-2">
          <span className="text-ui-fg-subtle">{d.label}</span>
          <span className="ml-auto txt-numeric text-ui-fg-base">{full(format)(d.value)}</span>
        </div>
      ))}
    </div>
  );
}

/**
 * The one chart for money (or, with `format="count"`, counts) over time (docs/design/design-system.md → Charts): rounded pillars, the
 * latest period in CarVolf blue and earlier ones in a light tint, the amount above each, short
 * stubs for empty periods. Bars grow in (instant under reduced motion). The chart is an image to
 * assistive tech; the same numbers sit in a visually hidden table.
 */
export function TrendChart({
  data,
  label,
  valueLabel,
  height = "h-72",
  format = "inr",
}: {
  data: TrendPoint[];
  label: string;
  valueLabel: string;
  height?: string;
  format?: TrendFormat;
}) {
  const motion = useChartMotion();
  const last = data.length - 1;
  return (
    <div>
      <ChartContainer config={config} role="img" aria-label={label} className={`aspect-auto ${height} w-full`}>
        <BarChart data={data} accessibilityLayer={false} margin={{ top: 28, right: 8, bottom: 0, left: 8 }}>
          <XAxis dataKey="short" tickLine={false} axisLine={false} tickMargin={12} className="[&_text]:fill-ui-fg-muted" />
          <ChartTooltip cursor={false} content={<Tip valueLabel={valueLabel} format={format} />} animationDuration={180} animationEasing="ease-out" />
          <Bar dataKey="value" maxBarSize={36} radius={999} minPointSize={6} {...motion(0)}>
            {data.map((d, i) => (
              <Cell key={d.key} fill={i === last ? "var(--chart-1)" : "var(--chart-muted)"} className="transition-opacity duration-150 hover:opacity-85" />
            ))}
            <LabelList
              dataKey="value"
              position="top"
              offset={10}
              className="fill-ui-fg-subtle txt-compact-xsmall txt-numeric"
              formatter={(v: unknown) => (Number(v) > 0 ? compact(format)(Number(v)) : "")}
            />
          </Bar>
        </BarChart>
      </ChartContainer>
      <table className="sr-only">
        <caption>{label}</caption>
        <thead>
          <tr>
            <th scope="col">Period</th>
            <th scope="col">{valueLabel}</th>
            {data[0]?.details?.map((d) => (
              <th key={d.label} scope="col">
                {d.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.key}>
              <th scope="row">{d.long}</th>
              <td>{full(format)(d.value)}</td>
              {d.details?.map((x) => (
                <td key={x.label}>{full(format)(x.value)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
