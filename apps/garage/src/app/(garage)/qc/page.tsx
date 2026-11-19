import type { Metadata } from "next";
import { connection } from "next/server";
import { Card } from "@/components/ui/card";
import { QcOverview } from "@/features/qc/qc-overview";
import { QcQueueTable } from "@/features/qc/qc-tables";
import { qcQueue } from "@/features/qc/queries";
import { requireModule } from "@/server/auth/session";
import { SectionTabs } from "@/components/layout/section-tabs";

export const metadata: Metadata = { title: "Quality Control" };

export default async function QcQueuePage() {
  const ctx = await requireModule("qc");
  await connection(); // "waiting since" is relative to now
  const rows = await qcQueue();
  return (
    <>
      <QcOverview
        branchName={ctx.branch.name}
        sectionTabs={<SectionTabs entry="service_order" access={ctx.access} label="Service Orders" className="mb-0" />}
      />
      <Card className="gap-0 py-0">
        <QcQueueTable rows={rows} now={new Date().toISOString()} />
      </Card>
    </>
  );
}
