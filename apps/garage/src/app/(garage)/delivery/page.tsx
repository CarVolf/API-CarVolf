import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { PageTabs } from "@/components/layout/page-tabs";
import Link from "next/link";
import { ScanLine } from "lucide-react";
import { ExportCsvButton } from "@/components/data-table/export-button";
import { Pagination } from "@/components/data-table/pagination";
import { TableToolbar } from "@/components/data-table/table-toolbar";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@bms-carvolf/ui/button";
import { Card } from "@bms-carvolf/ui/card";
import { DeliveryDialog, DeliveryDialogBody, DeliveryDialogLoading, DeliveryDialogMissing } from "@/features/delivery/delivery-dialog";
import { DeliveryTable } from "@/features/delivery/delivery-table";
import { getDeliveryView, workspaceData } from "@/features/delivery/view";
import { DELIVERY_SORT, listDeliveries } from "@bms-carvolf/core/features/delivery/queries";
import { DELIVERY_TAB_LABELS, DELIVERY_TABS, type DeliveryTab } from "@bms-carvolf/core/features/delivery/schemas";
import { QueryTabs } from "@/components/layout/query-tabs";
import { can } from "@bms-carvolf/authorization/access";
import { parseListParams } from "@bms-carvolf/core/lib/list-params";
import { requireModule, type GarageContext } from "@bms-carvolf/core/server/auth/session";
import { TabsRow } from "@/components/layout/tabs-row";

export const metadata: Metadata = { title: "Ready to Deliver" };

export default async function DeliveryPage({ searchParams }: PageProps<"/delivery">) {
  const ctx = await requireModule("delivery");
  const sp = await searchParams;
  const params = parseListParams(sp, DELIVERY_SORT);
  const rawTab = typeof sp.tab === "string" ? sp.tab : "";
  const tab: DeliveryTab = (DELIVERY_TABS as readonly string[]).includes(rawTab) ? (rawTab as DeliveryTab) : DELIVERY_TABS[0];
  const { rows, total, counts } = await listDeliveries(ctx, params, tab);
  // ?open=<job id>: the delivery dialog over the list (row click). /delivery/<job id> is the same view as a page.
  const openId = typeof sp.open === "string" && /^[0-9a-f-]{36}$/i.test(sp.open) ? sp.open : null;
  const tabs = DELIVERY_TABS.map((t) => ({ value: t, label: DELIVERY_TAB_LABELS[t], count: t === "ready" || t === "gate_pass_issued" ? counts[t] : undefined }));

  return (
    <>
      <PageHeader
        title="Ready to Deliver"
        description="Paid vehicles: run the checklist and issue the gate pass."
      />
      <PageTabs
        actions={
          <>
            <ExportCsvButton href="/delivery/export" params={sp} access={ctx.access} module="delivery" />
            {can(ctx.access, "delivery", "edit") && (
              <Button variant="outline" asChild><Link href="/delivery/gate"><ScanLine />Gate View</Link></Button>
            )}
          </>
        } section="service_order" access={ctx.access} label="Job Cards" />
      <TabsRow
        filters={
          <TableToolbar inline placeholder="Job ID, job card number, gate pass, registration or customer" />
        }
      >
        <QueryTabs param="tab" label="Delivery status" tabs={tabs} value={tab} className="mb-0" />
      </TabsRow>
      <Card className="gap-0 py-0">
        <DeliveryTable rows={rows} filtered={Boolean(params.q)} tab={tab} canGate={can(ctx.access, "delivery", "edit")} />
        <Pagination total={total} page={params.page} size={params.size} />
      </Card>
      {openId && (
        <DeliveryDialog key={openId}>
          <Suspense fallback={<DeliveryDialogLoading />}>
            <OpenDelivery ctx={ctx} jobId={openId} />
          </Suspense>
        </DeliveryDialog>
      )}
    </>
  );
}

async function OpenDelivery({ ctx, jobId }: { ctx: GarageContext; jobId: string }) {
  await connection(); // OTP validity is relative to now
  const view = await getDeliveryView(ctx, jobId);
  return view ? <DeliveryDialogBody data={workspaceData(view)} /> : <DeliveryDialogMissing />;
}
