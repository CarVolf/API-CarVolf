import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ClipboardCheck, Lock } from "lucide-react";
import { DetailList } from "@/components/layout/detail-list";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { partAvailability, purchaseOrderStatus, workOrderStatus } from "@/config/status";
import { JobStrip } from "@/features/jobs/job-strip";
import { JobTimeline } from "@/features/jobs/job-timeline";
import { CreatePoButton, RemoveLineButton } from "@/features/job-sheets/line-controls";
import { getJobSheet, jobSheetEditOptions, type JobSheetDetail } from "@/features/job-sheets/queries";
import { QuickActions } from "@/features/job-sheets/quick-actions";
import { SheetActions } from "@/features/job-sheets/sheet-actions";
import { AssignButton, InstructionsForm, Recommendations } from "@/features/job-sheets/sheet-forms";
import { SheetProgress } from "@/features/job-sheets/sheet-progress";
import { TaskList } from "@/features/job-sheets/task-list";
import { formatRateBp } from "@/features/settings/settings-schemas";
import { can } from "@/lib/access";
import { formatDate, formatDateTime, formatDuration, formatINR } from "@/lib/format";
import { documentTotals } from "@/lib/money";
import { formatQty, toMilli } from "@/lib/quantity";
import { requireModule } from "@/server/auth/session";

export const metadata: Metadata = { title: "Service Order" };

type Line = JobSheetDetail["lines"][number];

const OPEN_STATUSES = ["received", "in_progress", "awaiting_parts", "paused"];
const OPEN_PO = ["draft", "pending", "partially_received"];

/** "2026-11-14" and "17:30" in India time, for the assign form. */
function indiaParts(d: Date | string | null) {
  if (!d) return { date: "", time: "" };
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(d));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const mins = Number(get("minute"));
  return { date: `${get("year")}-${get("month")}-${get("day")}`, time: `${get("hour")}:${mins < 30 ? "00" : "30"}` };
}

export default async function JobSheetPage({ params }: PageProps<"/job-sheets/[id]">) {
  const ctx = await requireModule("job_sheets");
  const { id } = await params;
  await connection(); // elapsed time is relative to now
  const data = await getJobSheet(id);
  if (!data) notFound();
  const { wo, job } = data;
  const options = await jobSheetEditOptions(job.branchId);
  const now = new Date();

  const canEdit = can(ctx.access, "job_sheets", "edit");
  const qcOn = ctx.access.modules.includes("qc");
  const editable = canEdit && !wo.isLocked && OPEN_STATUSES.includes(wo.status);
  const canCreatePo = can(ctx.access, "inventory", "create");
  const canSeePo = can(ctx.access, "inventory", "view");

  const tasksDone = data.tasks.filter((t) => t.status === "done" || t.status === "skipped").length;
  const openTasks = data.tasks.length - tasksDone;
  const remainingMinutes = data.tasks.filter((t) => t.status === "pending" || t.status === "in_progress").reduce((n, t) => n + (t.estimatedMinutes ?? 0), 0);
  const elapsed = wo.startedAt ? (new Date(wo.completedAt ?? now).getTime() - new Date(wo.startedAt).getTime()) / 60_000 : null;
  const overdue = !!wo.expectedDeliveryAt && new Date(wo.expectedDeliveryAt) < now && OPEN_STATUSES.concat("awaiting_qc").includes(wo.status);

  const partLines = data.lines.filter((l) => l.kind === "part");
  const serviceLines = data.lines.filter((l) => l.kind === "service");
  const otherLines = data.lines.filter((l) => l.kind === "labour" || l.kind === "other");
  const pendingParts = partLines.filter((l) => l.availability === "pending").length;
  const openPos = data.purchaseOrders.filter((p) => OPEN_PO.includes(p.status));
  const totals = documentTotals(data.lines.map((l) => ({ quantity: toMilli(l.quantity) / 1000, unitPrice: l.unitPrice, discount: l.discount, taxRate: l.taxRate })));
  const tag = workOrderStatus[wo.status];
  const expected = indiaParts(wo.expectedDeliveryAt);

  const poFor = (l: Line) => (l.partId ? data.purchaseOrders.filter((p) => p.partIds.includes(l.partId!)) : []);

  const amountTable = (lines: Line[], opts: { parts?: boolean; empty: string }) =>
    lines.length === 0 ? (
      <p className="px-4 pb-4 txt-compact-small text-ui-fg-muted">{opts.empty}</p>
    ) : (
      <Table label={opts.parts ? "Parts" : "Services and labour"}>
          <TableHeader>
            <TableRow className="hairline-t">
              <TableHead>{opts.parts ? "Part" : "Description"}</TableHead>
              {opts.parts && <TableHead>Availability</TableHead>}
              <TableHead className="text-right">Qty</TableHead>
              <TableHead className="text-right">Rate</TableHead>
              <TableHead className="text-right">GST</TableHead>
              <TableHead className="text-right">Amount</TableHead>
              {editable && (
                <TableHead className="w-12 px-2">
                  <span className="sr-only">Actions</span>
                </TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {lines.map((l) => {
              const av = l.availability ? partAvailability[l.availability] : null;
              const pos = poFor(l);
              return (
                <TableRow key={l.id}>
                  <TableCell>
                    <div className="txt-compact-small-plus">{l.description}</div>
                    {(l.partNumber || l.hsnSac) && (
                      <div className="txt-compact-xsmall text-ui-fg-muted">
                        {l.partNumber && <span className="font-mono">{l.partNumber}</span>}
                        {l.partNumber && l.hsnSac && " · "}
                        {l.hsnSac && <>HSN/SAC <span className="font-mono">{l.hsnSac}</span></>}
                      </div>
                    )}
                  </TableCell>
                  {opts.parts && (
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {av ? <Badge color={av.color}>{av.label}</Badge> : <span className="text-ui-fg-muted">Released</span>}
                        {pos.map((p) =>
                          canSeePo ? (
                            <Badge key={p.id} color={purchaseOrderStatus[p.status].color} render={<Link href={`/inventory/purchase-orders/${p.id}`} />}>
                              {p.number}
                            </Badge>
                          ) : (
                            <Badge key={p.id} color={purchaseOrderStatus[p.status].color}>
                              {p.number}
                            </Badge>
                          ),
                        )}
                      </div>
                      {l.availability === "pending" && (
                        <p className="mt-1 txt-compact-xsmall text-ui-fg-muted">
                          Reserved {formatQty(l.reservedQuantity)} of {formatQty(l.quantity, l.unit)}
                        </p>
                      )}
                    </TableCell>
                  )}
                  <TableCell className="text-right txt-numeric whitespace-nowrap">{formatQty(l.quantity, l.unit)}</TableCell>
                  <TableCell className="text-right txt-numeric whitespace-nowrap">{formatINR(l.unitPrice / 100)}</TableCell>
                  <TableCell className="text-right txt-numeric">{formatRateBp(l.taxRate)}</TableCell>
                  <TableCell className="text-right txt-numeric whitespace-nowrap">
                    {formatINR(l.total / 100)}
                    {l.discount > 0 && <div className="txt-compact-xsmall text-ui-fg-muted">incl. −{formatINR(l.discount / 100)}</div>}
                  </TableCell>
                  {editable && (
                    <TableCell className="px-2 py-1 text-right">{l.availability !== "issued" && <RemoveLineButton woId={wo.id} lineId={l.id} description={l.description} />}</TableCell>
                  )}
                </TableRow>
              );
            })}
          </TableBody>
      </Table>
    );

  return (
    <>
      <PageHeader
        title={wo.number}
        description={`${job.vehicle.make} ${job.vehicle.model} · ${job.vehicle.registrationNo} · ${job.customer.name}`}
        actions={
          <SheetActions
            woId={wo.id}
            number={wo.number}
            status={wo.status}
            isLocked={wo.isLocked}
            openTasks={openTasks}
            pendingParts={pendingParts}
            qc={qcOn}
            can={{ edit: canEdit, reopen: can(ctx.access, "job_sheets", "settings"), rwr: can(ctx.access, "rwr", "create") }}
          />
        }
      />

      <div className="mb-4 flex flex-col gap-4">
        <Card>
          <CardContent className="flex flex-col gap-4">
            <SheetProgress status={wo.status} qc={qcOn} />
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 lg:grid-cols-6">
              <div>
                <dt className="txt-compact-xsmall text-ui-fg-muted">Status</dt>
                <dd className="mt-0.5">
                  <Badge color={tag.color}>{tag.label}</Badge>
                </dd>
              </div>
              <div>
                <dt className="txt-compact-xsmall text-ui-fg-muted">Elapsed</dt>
                <dd className="txt-compact-medium-plus txt-numeric">{elapsed != null ? formatDuration(elapsed) : "Not started"}</dd>
              </div>
              <div>
                <dt className="txt-compact-xsmall text-ui-fg-muted">Est. Remaining</dt>
                <dd className="txt-compact-medium-plus txt-numeric">{openTasks === 0 ? "—" : remainingMinutes > 0 ? formatDuration(remainingMinutes) : "Not estimated"}</dd>
              </div>
              <div>
                <dt className="txt-compact-xsmall text-ui-fg-muted">Checklist</dt>
                <dd className="txt-compact-medium-plus txt-numeric">
                  {tasksDone}/{data.tasks.length}
                </dd>
              </div>
              <div>
                <dt className="txt-compact-xsmall text-ui-fg-muted">Bay</dt>
                <dd className="txt-compact-medium-plus">{data.bayName ?? "—"}</dd>
              </div>
              <div>
                <dt className="txt-compact-xsmall text-ui-fg-muted">Engineer</dt>
                <dd className="txt-compact-medium-plus">{data.engineer ?? "Not assigned"}</dd>
              </div>
            </dl>
          </CardContent>
        </Card>
        <JobStrip job={job} />
        {wo.isLocked && (
          <p className="flex items-center gap-2 rounded-inner bg-ui-bg-component px-3 py-2 txt-compact-small text-ui-fg-subtle">
            <Lock className="size-4 text-ui-fg-icon" aria-hidden />
            Completed {wo.completedAt ? formatDateTime(wo.completedAt) : ""} and locked. Reopening needs the Service Orders settings right.
          </p>
        )}
        {wo.status === "awaiting_qc" && (
          <p className="flex items-center gap-2 rounded-inner bg-ui-bg-component px-3 py-2 txt-compact-small text-ui-fg-subtle">
            <ClipboardCheck className="size-4 text-ui-fg-icon" aria-hidden />
            Work is complete and waiting for the QC inspector.
          </p>
        )}
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <Tabs defaultValue="work" className="min-w-0">
          <TabsList>
            <TabsTrigger value="work">Services & Parts</TabsTrigger>
            <TabsTrigger value="charges">Labour & Charges</TabsTrigger>
            <TabsTrigger value="inspection">Inspection</TabsTrigger>
            <TabsTrigger value="timeline">Timeline</TabsTrigger>
            <TabsTrigger value="notes">Notes</TabsTrigger>
            <TabsTrigger value="recommendations">Recommendations</TabsTrigger>
          </TabsList>

          <TabsContent value="work" className="mt-2 flex flex-col gap-4">
            <Card className="gap-0 py-0">
              <CardHeader className="py-4">
                <CardTitle>Tasks</CardTitle>
              </CardHeader>
              <TaskList
                woId={wo.id}
                tasks={data.tasks}
                editable={canEdit && !wo.isLocked && OPEN_STATUSES.includes(wo.status) && wo.status !== "paused"}
                hint={wo.status === "paused" ? "Paused. Resume to update tasks." : wo.status === "received" && canEdit ? "Marking the first task done starts the work." : null}
              />
            </Card>
            <Card className="gap-0 py-0">
              <CardHeader className="py-4">
                <CardTitle>Services</CardTitle>
              </CardHeader>
              {amountTable(serviceLines, { empty: "No services. Add one from Quick Actions." })}
            </Card>
            <Card className="gap-0 py-0">
              <CardHeader className="py-4">
                <CardTitle>Parts</CardTitle>
                {pendingParts > 0 && editable && canCreatePo && (
                  <CardAction>
                    <CreatePoButton woId={wo.id} pendingCount={pendingParts} />
                  </CardAction>
                )}
              </CardHeader>
              {pendingParts > 0 && (
                <p className="mx-4 mb-3 rounded-inner bg-ui-bg-subtle px-3 py-2 txt-compact-small text-ui-fg-subtle">
                  {pendingParts} {pendingParts === 1 ? "part is" : "parts are"} short. {openPos.length ? `On order: ${openPos.map((p) => p.number).join(", ")}. ` : ""}
                  Parts received against a PO are reserved for this Service Order automatically.
                </p>
              )}
              {amountTable(partLines, { parts: true, empty: "No parts. Add one from Quick Actions." })}
            </Card>
          </TabsContent>

          <TabsContent value="charges" className="mt-2 flex flex-col gap-4">
            <Card className="gap-0 py-0">
              <CardHeader className="py-4">
                <CardTitle>Labour & Other Charges</CardTitle>
              </CardHeader>
              {amountTable(otherLines, { empty: "No labour lines. Add labour from Quick Actions." })}
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>All Charges</CardTitle>
              </CardHeader>
              <CardContent>
                <dl className="ml-auto flex max-w-xs flex-col gap-2 txt-compact-small">
                  {[
                    ["Services", serviceLines],
                    ["Parts", partLines],
                    ["Labour & Other", otherLines],
                  ].map(([label, ls]) => (
                    <div key={label as string} className="flex justify-between">
                      <dt className="text-ui-fg-subtle">{label as string}</dt>
                      <dd className="txt-numeric">{formatINR((ls as Line[]).reduce((n, l) => n + l.taxableAmount, 0) / 100)}</dd>
                    </div>
                  ))}
                  {totals.discount > 0 && (
                    <div className="flex justify-between">
                      <dt className="text-ui-fg-subtle">Discounts (included)</dt>
                      <dd className="txt-numeric">−{formatINR(totals.discount / 100)}</dd>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <dt className="text-ui-fg-subtle">GST</dt>
                    <dd className="txt-numeric">{formatINR(totals.taxTotal / 100)}</dd>
                  </div>
                  {totals.roundOff !== 0 && (
                    <div className="flex justify-between">
                      <dt className="text-ui-fg-subtle">Round Off</dt>
                      <dd className="txt-numeric">{formatINR(totals.roundOff / 100)}</dd>
                    </div>
                  )}
                  <div className="flex justify-between hairline-t border-ui-border-base pt-2 txt-compact-medium-plus">
                    <dt>Estimated Total</dt>
                    <dd className="txt-numeric">{formatINR(totals.total / 100)}</dd>
                  </div>
                  <p className="txt-compact-xsmall text-ui-fg-muted">GST shown as CGST + SGST on the invoice, or IGST for an inter-state customer.</p>
                </dl>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="inspection" className="mt-2">
            <Card>
              <CardContent>
                {data.inspection ? (
                  <p className="txt-compact-medium">
                    Opened from inspection{" "}
                    <Link href={`/inspections/${data.inspection.id}`} className="font-mono text-ui-fg-interactive hover:underline">
                      {data.inspection.number}
                    </Link>
                    . Tasks marked with an action there became tasks on this Service Order.
                  </p>
                ) : (
                  <EmptyState icon={ClipboardCheck} title="No inspection" description={wo.source === "estimate" ? "This Service Order was opened from an approved estimate." : wo.source === "manual" ? "This Service Order was created directly." : "This Service Order wasn't opened from an inspection."} />
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="timeline" className="mt-2">
            <Card>
              <CardContent>
                <JobTimeline events={data.timeline} />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="notes" className="mt-2 flex flex-col gap-4">
            <Card>
              <CardHeader>
                <CardTitle>Customer Complaint</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="txt-small whitespace-pre-line">{job.complaint ?? "Not recorded."}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent>
                <InstructionsForm woId={wo.id} value={wo.instructions ?? ""} editable={canEdit && !wo.isLocked && !["delivered", "rwr", "cancelled"].includes(wo.status)} />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="recommendations" className="mt-2">
            <Card>
              <CardContent>
                <Recommendations
                  woId={wo.id}
                  editable={canEdit && !["rwr", "cancelled"].includes(wo.status)}
                  items={data.recommendations.map((r) => ({ id: r.id, text: r.text, priority: r.priority, dueKm: r.dueKm, dueDate: r.dueDate, author: r.author, resolved: !!r.resolvedJobId }))}
                />
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Payment Summary</CardTitle>
            </CardHeader>
            <CardContent>
              <DetailList
                columns={1}
                items={[
                  ["Estimated Total", <span key="t" className="txt-numeric">{formatINR(wo.estimatedTotal / 100)}</span>],
                  [
                    "Billing",
                    data.invoice ? (data.invoice.status === "issued" ? `Invoice${data.invoice.number ? ` ${data.invoice.number}` : ""} issued` : "Draft invoice ready") : "Not billed",
                  ],
                ]}
              />
            </CardContent>
          </Card>
          {editable && (
            <Card>
              <CardHeader>
                <CardTitle>Quick Actions</CardTitle>
              </CardHeader>
              <CardContent>
                <QuickActions woId={wo.id} services={options.services} parts={options.parts} />
              </CardContent>
            </Card>
          )}
          <Card>
            <CardHeader>
              <CardTitle>Assignment</CardTitle>
              {canEdit && !["delivered", "rwr", "cancelled"].includes(wo.status) && (
                <CardAction>
                  <AssignButton
                    woId={wo.id}
                    number={wo.number}
                    engineers={options.engineers}
                    bays={options.bays}
                    defaults={{ engineerStaffId: wo.engineerStaffId ?? "", bayId: wo.bayId ?? "", expectedDate: expected.date, expectedTime: expected.time }}
                  />
                </CardAction>
              )}
            </CardHeader>
            <CardContent>
              <DetailList
                columns={1}
                items={[
                  ["Engineer", data.engineer ?? "Not assigned"],
                  ["Bay", data.bayName ?? "—"],
                  [
                    "Expected Delivery",
                    wo.expectedDeliveryAt ? (
                      <span key="e" className={overdue ? "text-ui-fg-error" : undefined}>
                        {formatDateTime(wo.expectedDeliveryAt)}
                        {overdue && " · Overdue"}
                      </span>
                    ) : (
                      "Not set"
                    ),
                  ],
                  ["Started", wo.startedAt ? formatDateTime(wo.startedAt) : "Not started"],
                  ["Opened", formatDate(wo.createdAt)],
                  ["Reopened", wo.reopenCount > 0 ? `${wo.reopenCount} ${wo.reopenCount === 1 ? "time" : "times"}` : null],
                ]}
              />
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
