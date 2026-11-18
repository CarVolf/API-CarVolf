import type { Metadata } from "next";
import Link from "next/link";
import { Building2 } from "lucide-react";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { AddBranchButton } from "@/features/branches/add-branch-button";
import { listBranches } from "@/features/branches/queries";
import { getLocationOptions } from "@/features/master/locations";
import { can } from "@/lib/access";
import { formatMobile } from "@/lib/validation";
import { requireModule } from "@/server/auth/session";
import { markerColor, recordStatus } from "@/config/status";

export const metadata: Metadata = { title: "Branches" };

export default async function BranchesPage() {
  const ctx = await requireModule("branches");
  const [{ rows, allowance }, locations] = await Promise.all([listBranches(), getLocationOptions()]);
  const canCreate = can(ctx.access, "branches", "create");
  const limit = allowance.max === null ? "Unlimited branches" : `${allowance.used} of ${allowance.max} branch${allowance.max === 1 ? "" : "es"}`;

  return (
    <>
      <PageHeader
        title="Branches"
        description={[limit, allowance.planName ? `${allowance.planName} plan` : null].filter(Boolean).join(" · ")}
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
                className="flex flex-col gap-3 rounded-card hairline border-ui-border-base bg-ui-bg-base p-4 transition-colors hover:bg-ui-bg-base-hover"
              >
                <div className="min-w-0">
                  <p className="truncate txt-compact-medium-plus text-ui-fg-base">{b.name}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <span className="font-mono txt-compact-small text-ui-fg-subtle">{b.code}</span>
                    {b.isPrimary && <Badge color={markerColor}>Primary</Badge>}
                    <Badge color={status.color}>{status.label}</Badge>
                  </div>
                </div>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2 txt-compact-small">
                  <div>
                    <dt className="txt-compact-xsmall text-ui-fg-muted">City</dt>
                    <dd className="truncate">{[b.city, b.state].filter(Boolean).join(", ") || "—"}</dd>
                  </div>
                  <div>
                    <dt className="txt-compact-xsmall text-ui-fg-muted">Phone</dt>
                    <dd className="truncate txt-numeric">{b.phone ? formatMobile(b.phone) : "—"}</dd>
                  </div>
                  <div>
                    <dt className="txt-compact-xsmall text-ui-fg-muted">Type</dt>
                    <dd className="truncate">{b.type ?? "—"}</dd>
                  </div>
                  <div>
                    <dt className="txt-compact-xsmall text-ui-fg-muted">Active Bays</dt>
                    <dd className="txt-numeric">{b.bays}</dd>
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
