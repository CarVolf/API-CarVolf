"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { FeatureGarage } from "./queries";

/** Left column: All Garages, then each garage (search filters by name or code). */
export function GarageList({ garages, selectedId }: { garages: FeatureGarage[]; selectedId: string | null }) {
  const [q, setQ] = useState("");
  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    return term ? garages.filter((g) => g.name.toLowerCase().includes(term) || g.code.toLowerCase().includes(term)) : garages;
  }, [garages, q]);

  const item = (active: boolean) =>
    cn(
      "flex items-center justify-between gap-3 rounded-inner px-3 py-2 hover:bg-ui-bg-base-hover",
      active && "bg-ui-bg-highlight text-ui-fg-interactive-hover hover:bg-ui-bg-highlight",
    );

  return (
    <nav aria-label="Garages" className="flex flex-col gap-2 rounded-card hairline border-ui-border-base bg-ui-bg-base p-2">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ui-fg-icon" aria-hidden />
        <Input aria-label="Search garages" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search garage or code" className="pl-9" />
      </div>
      <Link href="/admin/features" aria-current={selectedId ? undefined : "page"} className={item(!selectedId)}>
        <span className="min-w-0">
          <span className="block txt-compact-medium-plus">All Garages</span>
          <span className="block txt-compact-xsmall text-ui-fg-muted">Overrides per module</span>
        </span>
      </Link>
      <ul className="flex max-h-[60vh] flex-col gap-0.5 overflow-y-auto lg:max-h-[calc(100vh-16rem)]">
        {shown.map((g) => {
          const active = g.id === selectedId;
          return (
            <li key={g.id}>
              <Link href={`/admin/features?garage=${g.id}`} aria-current={active ? "page" : undefined} className={item(active)}>
                <span className="min-w-0">
                  <span className="block truncate txt-compact-medium">{g.name}</span>
                  <span className="block truncate txt-compact-xsmall text-ui-fg-muted">
                    <span className="font-mono">{g.code}</span> · {g.planName ?? "No live plan"}
                  </span>
                </span>
                {g.overrides > 0 && (
                  <span className="shrink-0 txt-compact-xsmall text-ui-fg-subtle txt-numeric" title={`${g.overrides} overrides`}>
                    {g.overrides} {g.overrides === 1 ? "override" : "overrides"}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
        {shown.length === 0 && <li className="px-3 py-6 text-center txt-compact-small text-ui-fg-muted">No garages match &ldquo;{q}&rdquo;.</li>}
      </ul>
    </nav>
  );
}
