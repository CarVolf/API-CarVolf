import type { Metadata } from "next";
import { connection } from "next/server";
import { Card } from "@bms-carvolf/ui/card";
import { QcOverview } from "@/features/qc/qc-overview";
import { QcQueueTable } from "@/features/qc/qc-tables";
import { qcQueue } from "@bms-carvolf/core/features/qc/queries";
import { requireModule } from "@bms-carvolf/core/server/auth/session";

export const metadata: Metadata = { title: "Quality Control" };

export default async function QcQueuePage() {
  const ctx = await requireModule("qc");
  await connection(); // "waiting since" is relative to now
  const rows = await qcQueue();
  return (
    <>
      <QcOverview
        access={ctx.access}
      />
      <Card className="gap-0 py-0">
        <QcQueueTable rows={rows} now={new Date().toISOString()} />
      </Card>
    </>
  );
}
