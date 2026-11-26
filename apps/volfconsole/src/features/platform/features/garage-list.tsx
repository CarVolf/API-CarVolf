"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Layers, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { MatrixGarage } from "./queries";

const STATUS_LABEL: Record<string, string> = { pending: "Pending", trial: "Trial", active: "Active", inactive: "Inactive", suspended: "Suspended" };

/** Left column: All Garages, then each garage with how many switchable features it has on. */
export function GarageList({ garages, selectedId, total }: { garages: MatrixGarage[]; selectedId: string | null; total: number }) {
  const [q, setQ] = useState("");
  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    return term ? garages.filter((g) => [g.name, g.code, g.city ?? ""].some((v) => v.toLowerCase().includes(term))) : garages;
  }, [garages, q]);

  const item = (active: boolean) =>
    cn("flex items-center gap-3 px-4 py-3 hover:bg-accent", active && "bg-info-subtle hover:bg-info-subtle");

  return (
    <nav aria-label="Garages" className="flex flex-col overflow-hidden rounded-xl border border-border bg-card">
      <div className="border-b border-border p-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input type="search" aria-label="Search garages" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search garage, code or city" className="pl-9" />
        </div>
      </div>
      <Link href="/admin/features" aria-current={selectedId ? undefined : "page"} className={cn(item(!selectedId), "border-b border-border")}>
        <Layers className={cn("size-5 shrink-0", !selectedId ? "text-primary" : "text-muted-foreground")} aria-hidden />
        <span className="min-w-0">
          <span className={cn("block text-sm font-medium", !selectedId && "text-primary")}>All Garages</span>
          <span className="block text-xs text-muted-foreground">Turn a feature on or off for every garage at once</span>
        </span>
      </Link>
      <ul className="max-h-[60vh] overflow-y-auto lg:max-h-[calc(100vh-14rem)]">
        {shown.map((g) => {
          const active = g.id === selectedId;
          const meta = [g.city, g.planName ?? "No live plan", STATUS_LABEL[g.status] ?? g.status].filter(Boolean).join(" · ");
          return (
            <li key={g.id} className="border-b border-border last:border-0">
              <Link href={`/admin/features?garage=${g.id}`} aria-current={active ? "page" : undefined} className={item(active)}>
                <span className="min-w-0 flex-1">
                  <span className={cn("block truncate text-sm font-medium", active && "text-primary")}>{g.name}</span>
                  <span className={cn("block truncate text-xs", g.status === "pending" || g.status === "suspended" ? "text-warning-text" : "text-muted-foreground")}>{meta}</span>
                </span>
                <span className="shrink-0 text-xs tabular-nums text-muted-foreground" title={`${g.on} of ${total} switchable features on`}>
                  {formatNumber(g.on)}/{formatNumber(total)} on
                </span>
              </Link>
            </li>
          );
        })}
        {shown.length === 0 && <li className="px-4 py-6 text-center text-sm text-muted-foreground">No garages match &ldquo;{q}&rdquo;.</li>}
      </ul>
    </nav>
  );
}
