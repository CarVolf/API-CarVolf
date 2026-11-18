import Link from "next/link";
import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDuration, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  reworkRate,
  sortEngineers,
  type EngineerRow,
  type EngineerSort,
  type EngineerSortKey,
} from "./periods";

const COLUMNS: { key: EngineerSortKey; label: string; numeric?: boolean }[] = [
  { key: "name", label: "Engineer" },
  { key: "completed", label: "Jobs Completed", numeric: true },
  { key: "active", label: "Active", numeric: true },
  { key: "turnaround", label: "Avg. Turnaround", numeric: true },
  { key: "rework", label: "Rework Rate", numeric: true },
];

const pct = (f: number) => `${Math.round(f * 1000) / 10}%`;

/** Sortable by URL (?sort=completed.desc); the rows are a small array already aggregated in SQL. */
export function EngineerTable({
  rows,
  sort,
  baseQuery,
}: {
  rows: EngineerRow[];
  sort: EngineerSort;
  baseQuery: string;
}) {
  const sorted = sortEngineers(rows, sort);
  const href = (key: EngineerSortKey) => {
    const q = new URLSearchParams(baseQuery);
    const dir =
      sort.key === key
        ? sort.dir === "desc"
          ? "asc"
          : "desc"
        : key === "name"
          ? "asc"
          : "desc";
    q.set("sort", `${key}.${dir}`);
    return `?${q.toString()}`;
  };
  return (
    <Table label="Engineer performance">
      <caption className="sr-only">Engineer performance</caption>
      <TableHeader>
        <TableRow>
          {COLUMNS.map((c) => {
            const active = sort.key === c.key;
            const Icon = !active
              ? ChevronsUpDown
              : sort.dir === "asc"
                ? ArrowUp
                : ArrowDown;
            return (
              <TableHead
                key={c.key}
                aria-sort={
                  active
                    ? sort.dir === "asc"
                      ? "ascending"
                      : "descending"
                    : undefined
                }
                className={cn(c.numeric && "text-right")}
              >
                <Link
                  href={href(c.key)}
                  scroll={false}
                  replace
                  className={cn(
                    "inline-flex items-center gap-1 hover:text-ui-fg-base",
                    c.numeric && "flex-row-reverse",
                  )}
                >
                  {c.label}
                  <Icon
                    className={cn("size-3.5", !active && "text-ui-fg-icon")}
                    aria-hidden
                  />
                </Link>
              </TableHead>
            );
          })}
        </TableRow>
      </TableHeader>
      <TableBody>
        {sorted.map((r) => {
          const rate = reworkRate(r);
          return (
            <TableRow key={r.staffId}>
              <TableCell className="text-ui-fg-base">{r.name}</TableCell>
              <TableCell className="text-right txt-numeric">
                {formatNumber(r.completed)}
              </TableCell>
              <TableCell className="text-right txt-numeric">
                {formatNumber(r.active)}
              </TableCell>
              <TableCell className="text-right txt-numeric">
                {r.turnaroundMinutes == null
                  ? "—"
                  : formatDuration(r.turnaroundMinutes)}
              </TableCell>
              <TableCell className="text-right txt-numeric">
                {rate == null ? (
                  "—"
                ) : (
                  <>
                    {pct(rate)}
                    <span className="ml-1 txt-compact-xsmall text-ui-fg-muted">
                      ({r.qcFails}/{r.qcAttempts})
                    </span>
                  </>
                )}
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
