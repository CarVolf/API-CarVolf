import { RouteTabs } from "@/components/layout/route-tabs";
import { TabsRow } from "@/components/layout/tabs-row";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/layout/stat-card";
import { Card, CardDescription, CardHeader } from "@/components/ui/card";
import { qcStats } from "./queries";

export const QC_TABS = [
  { href: "/qc", label: "Queue" },
  { href: "/qc/history", label: "History" },
];

/**
 * Header, stats and tabs shared by the Queue and History tabs. `sectionTabs` (the Service
 * Orders tabs) goes straight under the title, above the stats; the page actions share the
 * first tab row.
 */
export async function QcOverview({
  branchName,
  actions,
  sectionTabs,
}: {
  branchName: string;
  actions?: React.ReactNode;
  sectionTabs?: React.ReactNode;
}) {
  const stats = await qcStats();
  return (
    <>
      <PageHeader title="Quality Control" description={`Pass/fail checks at ${branchName} before a vehicle is ready for delivery.`} />
      {sectionTabs && <TabsRow actions={actions}>{sectionTabs}</TabsRow>}
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Pending QC" value={stats.pending} />
        <StatCard
          label="7-Day Pass Rate"
          value={stats.passRate == null ? "—" : `${stats.passRate}%`}
          hint={stats.checks7d ? `${stats.checks7d} ${stats.checks7d === 1 ? "check" : "checks"}, first attempts and rechecks` : "No checks in the last 7 days"}
        />
        <StatCard label="Ready for Delivery" value={stats.readyForDelivery} />
        <Card size="sm">
          <CardHeader>
            <CardDescription>Common Failure Points</CardDescription>
            {stats.failures.length === 0 ? (
              <p className="txt-compact-small text-ui-fg-muted">No failed items in 30 days.</p>
            ) : (
              <ol className="flex flex-col gap-1">
                {stats.failures.map((f) => (
                  <li key={`${f.section}:${f.item}`} className="flex justify-between gap-2 txt-compact-small">
                    <span className="truncate">{f.item}</span>
                    <span className="txt-numeric text-ui-fg-muted">{f.n}</span>
                  </li>
                ))}
              </ol>
            )}
          </CardHeader>
        </Card>
      </div>
      {sectionTabs ? (
        <RouteTabs label="Quality control" tabs={QC_TABS} />
      ) : (
        <TabsRow actions={actions}>
          <RouteTabs label="Quality control" tabs={QC_TABS} className="mb-0" />
        </TabsRow>
      )}
    </>
  );
}
