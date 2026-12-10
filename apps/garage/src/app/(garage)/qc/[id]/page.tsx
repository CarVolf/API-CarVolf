import type { Metadata } from "next";
import { PageTabs } from "@/components/layout/page-tabs";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ClipboardCheck } from "lucide-react";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { StatusBadge } from "@/components/carvolf/status-badge";
import { Button } from "@bms-carvolf/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@bms-carvolf/ui/card";
import { QC_SECTIONS } from "@bms-carvolf/core/config/checklists";
import { qcResult, workOrderStatus } from "@bms-carvolf/core/config/status";
import { JobStrip } from "@/features/jobs/job-strip";
import { QcChecklist } from "@/features/qc/qc-checklist";
import { QC_TABS } from "@/features/qc/qc-overview";
import { getQcSheet } from "@bms-carvolf/core/features/qc/queries";
import { can } from "@bms-carvolf/authorization/access";
import { formatDateTime } from "@bms-carvolf/utils/format";
import { requireModule } from "@bms-carvolf/core/server/auth/session";
import { NEW_TAB } from "@bms-carvolf/core/lib/new-tab";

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
      <PageHeader back="/qc"
        title={`QC · ${wo.number}`}
        description={`Attempt ${data.checks.length + 1}${data.engineer ? ` · Engineer ${data.engineer}` : ""}${data.bayName ? ` · ${data.bayName}` : ""}`}
      />
      <PageTabs
        actions={
          can(ctx.access, "job_sheets", "view") ? (
            <Button variant="outline" size="lg" asChild><Link href={`/job-sheets/${wo.id}`} {...NEW_TAB}>Open Job Card</Link></Button>
          ) : undefined
        } tabs={[QC_TABS[0]!, { href: `/qc/${wo.id}`, label: "Checklist" }, QC_TABS[1]!]} label="Quality control" />
      <div className="mb-4">
        <JobStrip job={job} />
      </div>

      {!waiting ? (
        <Card>
          <CardContent>
            <EmptyState
              icon={ClipboardCheck}
              title={`${wo.number} isn't waiting for QC`}
              description={`It's ${tag.label.toLowerCase()}. Only job cards marked work complete can be checked.`}
              action={
                <Button variant="outline" asChild><Link href="/qc">Back to Queue</Link></Button>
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
                <p className="mb-2 text-sm text-muted-foreground">
                  {tasksDone} of {data.tasks.length} tasks done
                </p>
                <ul className="flex flex-col gap-1.5">
                  {data.tasks.map((t) => (
                    <li key={t.id} className="flex justify-between gap-2 text-sm">
                      <span className={t.status === "skipped" ? "text-muted-foreground line-through" : undefined}>{t.title}</span>
                      <span className="shrink-0 text-muted-foreground">{t.status === "done" ? "Done" : t.status === "skipped" ? "Skipped" : "Open"}</span>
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
                  <p className="text-sm whitespace-pre-line">{wo.instructions}</p>
                </CardContent>
              </Card>
            )}
            <Card>
              <CardHeader>
                <CardTitle>Earlier Attempts</CardTitle>
              </CardHeader>
              <CardContent>
                {data.checks.length === 0 ? (
                  <p className="text-sm text-muted-foreground">First check for this job card.</p>
                ) : (
                  <ol className="flex flex-col gap-3">
                    {data.checks.map((c) => (
                      <li key={c.id} className="flex flex-col gap-1 text-sm">
                        <div className="flex items-center justify-between gap-2">
                          <span>
                            Attempt {c.attempt} · score <span className="tabular-nums">{c.score ?? 0}</span>
                          </span>
                          {c.result && <StatusBadge tone={qcResult[c.result].color}>{qcResult[c.result].label}</StatusBadge>}
                        </div>
                        {c.failed.length > 0 && <p className="text-muted-foreground">{c.failed.map((f) => (f.remarks ? `${f.item} (${f.remarks})` : f.item)).join(", ")}</p>}
                        <p className="text-xs text-muted-foreground">{[c.inspector, c.checkedAt ? formatDateTime(c.checkedAt) : null].filter(Boolean).join(" · ")}</p>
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
