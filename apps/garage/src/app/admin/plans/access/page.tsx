import type { Metadata } from "next";
import { requirePlatform } from "@/server/auth/session";
import { PlanAccessMatrix } from "@/features/platform/plans/plan-access-matrix";
import { PlansHeader } from "@/features/platform/plans/plans-nav";
import { planAccessData } from "@/features/platform/plans/queries";

export const metadata: Metadata = { title: "Plan Access" };

export default async function PlanAccessPage() {
  const ctx = await requirePlatform("plans");
  const canEdit = ctx.platform.role === "super_admin";
  const data = await planAccessData();
  return (
    <>
      <PlansHeader canEdit={canEdit} description="Modules each plan unlocks. Garage Features overrides still apply on top. Changes reach signed-in staff within a minute." />
      <PlanAccessMatrix key={JSON.stringify(data.plans.map((p) => [p.id, p.modules]))} data={data} canEdit={canEdit} />
    </>
  );
}
