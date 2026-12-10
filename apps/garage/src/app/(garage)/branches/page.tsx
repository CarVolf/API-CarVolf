import type { Metadata } from "next";
import Link from "next/link";
import { Building2 } from "lucide-react";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { PageTabs } from "@/components/layout/page-tabs";
import { StatusBadge } from "@/components/carvolf/status-badge";
import { Card } from "@bms-carvolf/ui/card";
import { AddBranchButton } from "@/features/branches/add-branch-button";
import { listBranches } from "@bms-carvolf/core/features/branches/queries";
import { getLocationOptions } from "@bms-carvolf/core/features/master/locations";
import { can } from "@bms-carvolf/authorization/access";
import { formatMobile } from "@bms-carvolf/core/lib/validation";
import { requireModule } from "@bms-carvolf/core/server/auth/session";
import { markerColor, recordStatus } from "@bms-carvolf/core/config/status";

export const metadata: Metadata = { title: "Branches" };

export default async function BranchesPage() {
  const ctx = await requireModule("branches");
  const [{ rows, allowance }, locations] = await Promise.all([listBranches(), getLocationOptions()]);
  const canCreate = can(ctx.access, "branches", "create");
  const limit = allowance.max === null ? "Unlimited branches" : `${allowance.used} of ${allowance.max} branch${allowance.max === 1 ? "" : "es"}`;

  return (
    <>
      <PageHeader title="Branches" description={[limit, allowance.planName ? `${allowance.planName} plan` : null].filter(Boolean).join(" · ")} />
      <PageTabs
        tabs={[{ href: "/branches", label: "Branches" }]}
        label="Branches"
        actions={canCreate ? <AddBranchButton locations={locations} allowance={allowance} /> : undefined}
      />
      {rows.length === 0 ? (
        <Card>
          <EmptyState icon={Building2} title="No branches yet" description="CarVolf sets up the primary branch when the garage is approved." />
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((b) => {
            const status = recordStatus[b.status];
            return (
              <Link
                key={b.id}
                href={`/branches/${b.id}`}
                className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5 transition-colors hover:bg-accent"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-foreground">{b.name}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-sm text-muted-foreground">{b.code}</span>
                    {b.isPrimary && <StatusBadge tone={markerColor}>Primary</StatusBadge>}
                    <StatusBadge tone={status.color}>{status.label}</StatusBadge>
                  </div>
                </div>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                  <div>
                    <dt className="text-xs text-muted-foreground">City</dt>
                    <dd className="truncate">{[b.city, b.state].filter(Boolean).join(", ") || "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Phone</dt>
                    <dd className="truncate tabular-nums">{b.phone ? formatMobile(b.phone) : "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Type</dt>
                    <dd className="truncate">{b.type ?? "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Active Bays</dt>
                    <dd className="tabular-nums">{b.bays}</dd>
                  </div>
                </dl>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
