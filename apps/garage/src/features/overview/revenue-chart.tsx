"use client";

import { TrendChart } from "@bms-carvolf/ui/trend-chart";
import { monthLabel } from "@bms-carvolf/core/features/payments/periods";
import type { MonthPoint } from "@bms-carvolf/core/features/overview/queries";

/** Revenue trend on the overview: invoiced per month, with collections in the tooltip. Paise in. */
export function RevenueChart({ data, label }: { data: MonthPoint[]; label: string }) {
  return (
    <TrendChart
      label={label}
      valueLabel="Invoiced"
      data={data.map((d) => ({
        key: d.month,
        short: monthLabel(d.month).slice(0, 3),
        long: monthLabel(d.month),
        value: d.invoiced / 100,
        details: [{ label: "Collected", value: d.collected / 100 }],
      }))}
    />
  );
}
