import type { Metadata } from "next";
import { connection } from "next/server";
import { requirePlatform } from "@bms-carvolf/core/server/auth/session";
import { AddonsTable } from "@/features/platform/plans/addons-table";
import { PlansHeader } from "@/features/platform/plans/plans-nav";
import { listAddons } from "@bms-carvolf/core/features/platform/plans/queries";

export const metadata: Metadata = { title: "Add-ons" };

export default async function AddonsPage() {
  const ctx = await requirePlatform("plans");
  await connection(); // "garages using" counts add-ons that haven't ended yet
  const canEdit = ctx.platform.role === "super_admin";
  const rows = await listAddons();
  return (
    <>
      <PlansHeader canEdit={canEdit} description="Extras garages can buy on top of their plan." />
      <AddonsTable rows={rows.map(({ id, code, name, unit, price, isActive, garages }) => ({ id, code, name, unit, price, isActive, garages }))} canEdit={canEdit} />
    </>
  );
}
