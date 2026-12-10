import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Info } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@bms-carvolf/ui/card";
import { DeliveryHeader } from "@/features/delivery/delivery-dialog";
import { DeliveryWorkspace } from "@/features/delivery/delivery-workspace";
import { getDeliveryView } from "@/features/delivery/view";
import { JobTimeline } from "@/features/jobs/job-timeline";
import { formatDateTime } from "@bms-carvolf/utils/format";
import { requireModule } from "@bms-carvolf/core/server/auth/session";

export const metadata: Metadata = { title: "Vehicle Delivery" };

/** Opened directly (a link, a refresh). From the Vehicle Delivery list the same view opens as a dialog. */
export default async function DeliveryDetailPage({ params }: PageProps<"/delivery/[jobId]">) {
  const ctx = await requireModule("delivery");
  const { jobId } = await params;
  await connection(); // OTP validity is relative to now
  const view = await getDeliveryView(ctx, jobId);
  if (!view) notFound();
  const { timeline, readyAt, ...data } = view;
  const notReady = !data.ready && !data.delivered;

  return (
    <>
      <PageHeader
        back="/delivery"
        title={`Deliver ${data.job.vehicle.registrationNo}`}
        description={readyAt ? `Ready since ${formatDateTime(readyAt)}` : undefined}
      />
      {notReady && (
        <p className="mb-4 flex items-center gap-2 rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
          <Info className="size-4" aria-hidden />
          {data.job.jobNumber} is {data.status.label.toLowerCase()}. Delivery opens when the vehicle passes QC.
        </p>
      )}
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <DeliveryHeader data={data} asDialog={false} />
        <DeliveryWorkspace data={data} />
      </div>
      <Card className="mt-4">
        <CardHeader>
          <CardTitle>Timeline</CardTitle>
        </CardHeader>
        <CardContent>
          <JobTimeline events={timeline} />
        </CardContent>
      </Card>
    </>
  );
}
