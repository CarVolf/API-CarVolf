import type { Metadata } from "next";
import Link from "next/link";
import { ScanLine } from "lucide-react";
import { ExportCsvButton } from "@/components/data-table/export-button";
import { Pagination } from "@/components/data-table/pagination";
import { TableToolbar } from "@/components/data-table/table-toolbar";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DeliveryTable } from "@/features/delivery/delivery-table";
import { DELIVERY_SORT, listDeliveries } from "@/features/delivery/queries";
import { DELIVERY_TAB_LABELS, DELIVERY_TABS, type DeliveryTab } from "@/features/delivery/schemas";
import { QueryTabs } from "@/components/layout/query-tabs";
import { can } from "@/lib/access";
import { parseListParams } from "@/lib/list-params";
import { requireModule } from "@/server/auth/session";
import { SectionTabs } from "@/components/layout/section-tabs";
import { TabsRow } from "@/components/layout/tabs-row";

export const metadata: Metadata = { title: "Vehicle Delivery" };

export default async function DeliveryPage({ searchParams }: PageProps<"/delivery">) {
  const ctx = await requireModule("delivery");
  const sp = await searchParams;
  const params = parseListParams(sp, DELIVERY_SORT);
  const rawTab = typeof sp.tab === "string" ? sp.tab : "";
  const tab: DeliveryTab = (DELIVERY_TABS as readonly string[]).includes(rawTab) ? (rawTab as DeliveryTab) : "ready";
  const { rows, total, counts } = await listDeliveries(ctx, params, tab);
  const tabs = DELIVERY_TABS.map((t) => ({ value: t, label: DELIVERY_TAB_LABELS[t], count: t === "ready" || t === "gate_pass_issued" ? counts[t] : undefined }));

  return (
    <>
      <PageHeader
        title="Vehicle Delivery"
        description={`Vehicles at ${ctx.branch.name} whose bill is paid or allowed Pay Later: run the handover checklist and issue the gate pass. Unpaid vehicles wait under Payments.`}
      />
      <TabsRow
        actions={
          <>
            <ExportCsvButton href="/delivery/export" params={sp} access={ctx.access} module="delivery" />
            {can(ctx.access, "delivery", "edit") && (
              <Button variant="secondary" nativeButton={false} render={<Link href="/delivery/gate" />}>
                <ScanLine />
                Gate View
              </Button>
            )}
          </>
        }
      >
        <SectionTabs entry="service_order" access={ctx.access} label="Service Orders" className="mb-0" />
      </TabsRow>
      <QueryTabs param="tab" label="Delivery status" tabs={tabs} value={tab} />
      <Card className="gap-0 py-0">
        <TableToolbar placeholder="Job ID, WO number, gate pass, registration or customer" />
        <DeliveryTable rows={rows} filtered={Boolean(params.q)} tab={tab} />
        <Pagination total={total} page={params.page} size={params.size} />
      </Card>
    </>
  );
}
