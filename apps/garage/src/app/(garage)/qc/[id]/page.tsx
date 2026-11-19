import type { Metadata } from "next";
import { TabsRow } from "@/components/layout/tabs-row";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ClipboardCheck } from "lucide-react";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { RouteTabs } from "@/components/layout/route-tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { QC_SECTIONS } from "@/config/checklists";
import { qcResult, workOrderStatus } from "@/config/status";
import { JobStrip } from "@/features/jobs/job-strip";
import { QcChecklist } from "@/features/qc/qc-checklist";
import { QC_TABS } from "@/features/qc/qc-overview";
import { getQcSheet } from "@/features/qc/queries";
import { can } from "@/lib/access";
import { formatDateTime } from "@/lib/format";
import { requireModule } from "@/server/auth/session";

export const metadata: Metadata = { title: "QC Checklist" };

export default async function QcChecklistPage({ params }: PageProps<"/qc/[id]">) {
  const ctx = await requireModule("qc");
  const { id } = await params;
  const data = await getQcSheet(id);
  if (!data) notFound();
  const { wo, job } = data;
  const tag = workOrderStatus[wo.status];
  const waiting = wo.status === "awaiting_qc";
  const canSubmit = waiting && can(ctx.access, "qc", "create");
  const tasksDone = data.tasks.filter((t) => t.status === "done").length;

  return (
    <>
      <PageHeader
        title={`QC · ${wo.number}`}
        description={`Attempt ${data.checks.length + 1}${data.engineer ? ` · Engineer ${data.engineer}` : ""}${data.bayName ? ` · ${data.bayName}` : ""}`}
      />
      <TabsRow
        actions={
          can(ctx.access, "job_sheets", "view") ? (
            <Button variant="secondary" size="large" nativeButton={false} render={<Link href={`/job-sheets/${wo.id}`} />}>
              Open Job Sheet
            </Button>
          ) : undefined
        }
      >
        <RouteTabs label="Quality control" tabs={[QC_TABS[0]!, { href: `/qc/${wo.id}`, label: "Checklist" }, QC_TABS[1]!]} className="mb-0" />
      </TabsRow>
      <div className="mb-4">
        <JobStrip job={job} />
      </div>

      {!waiting ? (
        <Card>
          <CardContent>
            <EmptyState
              icon={ClipboardCheck}
              title={`${wo.number} isn't waiting for QC`}
              description={`It's ${tag.label.toLowerCase()}. Only job sheets marked work complete can be checked.`}
              action={
                <Button variant="secondary" nativeButton={false} render={<Link href="/qc" />}>
                  Back to Queue
                </Button>
              }
            />
          </CardContent>
        </Card>
      ) : (
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0">
            <QcChecklist
              woId={wo.id}
              number={wo.number}
              sections={QC_SECTIONS}
              inspectors={data.inspectors}
              defaultInspectorId={data.defaultInspectorId}
              canSubmit={canSubmit}
            />
          </div>
          <div className="flex flex-col gap-4">
            <Card>
              <CardHeader>
                <CardTitle>Work Done</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="mb-2 txt-compact-small text-ui-fg-muted">
                  {tasksDone} of {data.tasks.length} tasks done
                </p>
                <ul className="flex flex-col gap-1.5">
                  {data.tasks.map((t) => (
                    <li key={t.id} className="flex justify-between gap-2 txt-compact-small">
                      <span className={t.status === "skipped" ? "text-ui-fg-muted line-through" : undefined}>{t.title}</span>
                      <span className="shrink-0 text-ui-fg-muted">{t.status === "done" ? "Done" : t.status === "skipped" ? "Skipped" : "Open"}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
            {wo.instructions && (
              <Card>
                <CardHeader>
                  <CardTitle>Instructions</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="txt-small whitespace-pre-line">{wo.instructions}</p>
                </CardContent>
              </Card>
            )}
            <Card>
              <CardHeader>
                <CardTitle>Earlier Attempts</CardTitle>
              </CardHeader>
              <CardContent>
                {data.checks.length === 0 ? (
                  <p className="txt-compact-small text-ui-fg-muted">First check for this job sheet.</p>
                ) : (
                  <ol className="flex flex-col gap-3">
                    {data.checks.map((c) => (
                      <li key={c.id} className="flex flex-col gap-1 txt-compact-small">
                        <div className="flex items-center justify-between gap-2">
                          <span>
                            Attempt {c.attempt} · score <span className="txt-numeric">{c.score ?? 0}</span>
                          </span>
                          {c.result && <Badge color={qcResult[c.result].color}>{qcResult[c.result].label}</Badge>}
                        </div>
                        {c.failed.length > 0 && <p className="text-ui-fg-subtle">{c.failed.map((f) => (f.remarks ? `${f.item} (${f.remarks})` : f.item)).join(", ")}</p>}
                        <p className="txt-compact-xsmall text-ui-fg-muted">{[c.inspector, c.checkedAt ? formatDateTime(c.checkedAt) : null].filter(Boolean).join(" · ")}</p>
                      </li>
                    ))}
                  </ol>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </>
  );
}
