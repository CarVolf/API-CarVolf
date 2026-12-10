import { Card, CardContent, CardHeader, CardTitle } from "@bms-carvolf/ui/card";
import type { LeaveBalance } from "@bms-carvolf/core/features/attendance/queries";
import { durationLabel, type MonthSummary } from "@bms-carvolf/core/features/attendance/rules";
import { LEAVE_TYPE_LABELS } from "@bms-carvolf/core/features/attendance/settings";

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/** The month's totals for one person. */
export function MonthSummaryCard({ summary, title }: { summary: MonthSummary; title: string }) {
  const rows: [string, string][] = [
    ["Present", fmt(summary.present)],
    ["Late", fmt(summary.late)],
    ["Half Day", fmt(summary.halfDay)],
    ["Absent", fmt(summary.absent)],
    ["On Leave", fmt(summary.leave)],
    ["Overtime", durationLabel(summary.overtimeMinutes)],
  ];
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div>
          <p className="text-2xl font-semibold tabular-nums">{summary.percent}%</p>
          <p className="text-xs text-muted-foreground">Attendance so far</p>
        </div>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
          {rows.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-2">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="font-medium tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}

/** Leave taken and left per type for the year. */
export function LeaveBalanceCard({ balances, year }: { balances: LeaveBalance[]; year: number }) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>Leave Balance {year}</CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="flex flex-col divide-y divide-border text-sm">
          {balances.map((b) => (
            <li key={b.type} className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0">
              <span>{LEAVE_TYPE_LABELS[b.type]}</span>
              <span className="text-right tabular-nums">
                <span className="font-medium">{b.left == null ? `${fmt(b.used)} taken` : `${fmt(b.left)} left`}</span>
                <span className="block text-xs text-muted-foreground">
                  {b.quota == null ? "No quota" : `${fmt(b.used)} of ${b.quota} used`}
                  {b.pending ? ` · ${fmt(b.pending)} pending` : ""}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
