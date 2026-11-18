import type { Metadata } from "next";
import { connection } from "next/server";
import { ClipboardCheck } from "lucide-react";
import { FilterChips } from "@/components/data-table/filter-chips";
import { Pagination } from "@/components/data-table/pagination";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { parseListParams } from "@/lib/list-params";
import { requirePlatform } from "@/server/auth/session";
import { ApprovalCard } from "@/features/platform/approvals/approval-card";
import { approvalCounts, listApprovals } from "@/features/platform/approvals/queries";
import { CHANGE_STATUS_LABELS, CHANGE_STATUSES, parseChangeStatus } from "@/features/platform/approvals/schemas";

export const metadata: Metadata = { title: "Pending Approvals" };

const EMPTY = {
  pending: { title: "No changes waiting", description: "Garage name, GSTIN, registered address and plan upgrade requests appear here when a garage files them." },
  approved: { title: "No approved changes yet", description: undefined },
  rejected: { title: "No rejected changes", description: undefined },
} as const;

export default async function ApprovalsPage({ searchParams }: PageProps<"/admin/approvals">) {
  await requirePlatform("approvals");
  await connection(); // current values are read live
  const sp = await searchParams;
  const status = parseChangeStatus(sp.status);
  const { page, size } = parseListParams(sp);
  const [counts, { rows, total }] = await Promise.all([approvalCounts(), listApprovals(status, page, size)]);

  return (
    <>
      <PageHeader title="Pending Approvals" description="Business details garages have asked CarVolf to change. Approving applies the value to the garage straight away." />
      <FilterChips
        className="mb-4"
        param="status"
        label="Request status"
        value={status}
        defaultValue="pending"
        options={CHANGE_STATUSES.map((s) => ({ value: s, label: CHANGE_STATUS_LABELS[s], count: counts[s] }))}
      />
      {rows.length === 0 ? (
        <div className="rounded-card hairline border-ui-border-base bg-ui-bg-base">
          <EmptyState icon={ClipboardCheck} title={EMPTY[status].title} description={EMPTY[status].description} />
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {rows.map((r) => (
            <ApprovalCard key={r.id} card={r} />
          ))}
          {total > size && (
            <div className="rounded-card hairline border-ui-border-base bg-ui-bg-base">
              <Pagination total={total} page={page} size={size} />
            </div>
          )}
        </div>
      )}
    </>
  );
}
