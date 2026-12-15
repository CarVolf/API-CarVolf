import type { Metadata } from "next";
import { Pagination } from "@/components/data-table/pagination";
import { TableToolbar } from "@/components/data-table/table-toolbar";
import { TabsRow } from "@/components/layout/tabs-row";
import { Card } from "@bms-carvolf/ui/card";
import { listPlanColumns, listPlanMatrix, listServiceCategories } from "@bms-carvolf/core/features/platform/masters/service-queries";
import { PlanMatrix } from "@/features/platform/masters/service-ui";
import { UrlComboboxFilter } from "@/features/platform/masters/ui-kit";
import { PlansHeader } from "@/features/platform/plans/plans-nav";
import { parseListParams } from "@bms-carvolf/core/lib/list-params";
import { requirePlatform } from "@bms-carvolf/core/server/auth/session";

export const metadata: Metadata = { title: "Plan Services" };

const str = (v: string | string[] | undefined) => (typeof v === "string" && v ? v : undefined);

/** Which master services each plan includes by default (plan_service). Super Admins change it. */
export default async function PlanServicesPage({ searchParams }: PageProps<"/admin/plans/services">) {
  const ctx = await requirePlatform("plans");
  const canEdit = ctx.platform.role === "super_admin";
  const sp = await searchParams;
  const params = parseListParams(sp);
  const [categories, plans] = await Promise.all([listServiceCategories("plans"), listPlanColumns("plans")]);
  const categoryId = categories.some((c) => c.id === str(sp.category)) ? str(sp.category) : undefined;
  const { rows, total } = await listPlanMatrix(params, { categoryId });

  return (
    <>
      <PlansHeader
        canEdit={canEdit}
        description="Services from Service Master that each plan includes. New garages on a plan start with these. A plan without its own list offers every active service, including ones added later."
      />
      <TabsRow
        filters={
          <TableToolbar inline placeholder="Service name or SAC">
            <UrlComboboxFilter param="category" label="Category" options={categories.map((c) => ({ value: c.id, label: c.name }))} />
          </TableToolbar>
        }
      />
      <Card className="gap-0 py-0">
        <PlanMatrix rows={rows} plans={plans} filtered={Boolean(params.q || categoryId)} canEdit={canEdit} />
        <Pagination total={total} page={params.page} size={params.size} />
      </Card>
    </>
  );
}
