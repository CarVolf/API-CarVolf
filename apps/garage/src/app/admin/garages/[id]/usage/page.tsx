import type { Metadata } from "next";
import { connection } from "next/server";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@bms-carvolf/ui/card";
import { getGarageUsage } from "@bms-carvolf/core/features/platform/garages/queries";
import { UsageMeters } from "@/features/subscription/usage-meters";

export const metadata: Metadata = { title: "Garage Usage" };

export default async function GarageUsagePage({ params }: PageProps<"/admin/garages/[id]/usage">) {
  const { id } = await params;
  await connection(); // "this month" is relative to today
  const { usage, live } = await getGarageUsage(id);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Usage</CardTitle>
        <CardDescription>{live ? `Against ${live.planName} limits. Months run on India time.` : "No live plan, so no limits apply."}</CardDescription>
      </CardHeader>
      <CardContent>
        <UsageMeters usage={usage} limits={live} />
      </CardContent>
    </Card>
  );
}
