import type { Metadata } from "next";
import { connection } from "next/server";
import { PageHeader } from "@/components/layout/page-header";
import { SectionTabs } from "@/components/layout/section-tabs";
import { TabsRow } from "@/components/layout/tabs-row";
import { AwaitingPayment } from "@/features/payments/awaiting-payment";
import { requireModule } from "@/server/auth/session";

export const metadata: Metadata = { title: "Payments" };

/**
 * Service Orders → Payments: the step between a completed Service Order and Ready to Deliver.
 * The vehicle is held here until its bill is paid in full or allowed Pay Later.
 */
export default async function ServiceOrderPaymentsPage() {
  const ctx = await requireModule("payments");
  await connection(); // the list changes with every payment

  return (
    <>
      <PageHeader title="Payments" description={`Completed vehicles at ${ctx.branch.name} held until their bill is paid. Paid or Pay Later vehicles move to Ready to Deliver.`} />
      <TabsRow>
        <SectionTabs entry="service_order" access={ctx.access} label="Service Orders" className="mb-0" />
      </TabsRow>
      <AwaitingPayment ctx={ctx} />
    </>
  );
}
