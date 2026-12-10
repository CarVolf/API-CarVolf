import type { Metadata } from "next";
import { requirePlatform } from "@bms-carvolf/core/server/auth/session";
import { PlanAccessMatrix } from "@/features/platform/plans/plan-access-matrix";
import { PlansHeader } from "@/features/platform/plans/plans-nav";
import { planAccessData } from "@bms-carvolf/core/features/platform/plans/queries";

export const metadata: Metadata = { title: "Plan Access" };

export default async function PlanAccessPage() {
  const ctx = await requirePlatform("plans");
  const canEdit = ctx.platform.role === "super_admin";
  const data = await planAccessData();
  return (
    <>
      <PlansHeader canEdit={canEdit} description="Modules each plan unlocks." />
      <PlanAccessMatrix key={JSON.stringify(data.plans.map((p) => [p.id, p.modules]))} data={data} canEdit={canEdit} />
    </>
  );
}
