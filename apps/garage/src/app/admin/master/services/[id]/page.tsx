import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Pagination } from "@/components/data-table/pagination";
import { TableToolbar } from "@/components/data-table/table-toolbar";
import { UrlSelectFilter } from "@/components/data-table/url-select-filter";
import { DetailList } from "@/components/layout/detail-list";
import { PageHeader } from "@/components/layout/page-header";
import { StatusBadge } from "@/components/carvolf/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@bms-carvolf/ui/card";
import { formatRate } from "@bms-carvolf/core/features/platform/masters/schemas";
import { getService, listGarageOverrides, listPlanColumns, listServiceCategories, OVERRIDE_SORT, partTypeOptions } from "@bms-carvolf/core/features/platform/masters/service-queries";
import { EditServiceButton, GarageOverrides } from "@/features/platform/masters/service-ui";
import { formatDuration, formatINR, formatNumber } from "@bms-carvolf/utils/format";
import { parseListParams } from "@bms-carvolf/core/lib/list-params";
import { requirePlatform } from "@bms-carvolf/core/server/auth/session";
import { masterStatus } from "@bms-carvolf/core/config/status";

export const metadata: Metadata = { title: "Master Service" };

export default async function MasterServicePage({ params, searchParams }: PageProps<"/admin/master/services/[id]">) {
  await requirePlatform("service_master");
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const service = await getService(id);
  if (!service) notFound();
  const list = parseListParams(sp, OVERRIDE_SORT);
  const changedOnly = sp.changed === "1";
  const [{ rows, total }, plans, categories, partTypes] = await Promise.all([
    listGarageOverrides(service, list, { changedOnly }),
    listPlanColumns(),
    listServiceCategories(),
    partTypeOptions(),
  ]);
  const inPlans = plans.filter((p) => service.planIds.includes(p.id)).map((p) => p.name);

  return (
    <>
      <PageHeader back="/admin/master/services"
        title={service.name}
        description={service.categoryName}
        actions={
          <>
            <EditServiceButton row={service} categories={categories} partTypes={partTypes} />
          </>
        }
      />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card className="order-2 gap-0 py-0 lg:order-1">
          <div className="flex flex-wrap items-baseline justify-between gap-2 px-4 pt-4">
            <h2 className="text-base font-semibold">Garage Overrides</h2>
            <p className="text-sm text-muted-foreground">
              {formatNumber(service.overrides)} of {formatNumber(service.garages)} garages changed price or time
            </p>
          </div>
          <TableToolbar placeholder="Garage name or code">
            <UrlSelectFilter param="changed" label="Show" options={[{ value: "1", label: "Changed only" }]} />
          </TableToolbar>
          <GarageOverrides service={service} rows={rows} filtered={Boolean(list.q || changedOnly)} />
          <Pagination total={total} page={list.page} size={list.size} />
        </Card>
        <Card className="order-1 lg:order-2">
          <CardHeader>
            <CardTitle>Master Defaults</CardTitle>
          </CardHeader>
          <CardContent>
            <DetailList
              columns={1}
              items={[
                ["Default Price", <span key="price" className="tabular-nums">{formatINR(service.defaultPrice / 100)}</span>],
                ["Time", formatDuration(service.defaultMinutes)],
                ["GST", formatRate(service.taxRate)],
                ["SAC", <span key="sac" className="font-mono">{service.sacCode ?? "—"}</span>],
                ["Status", <StatusBadge key="status" tone={masterStatus[service.status].color}>{masterStatus[service.status].label}</StatusBadge>],
                ["Plans", inPlans.length ? inPlans.join(", ") : "Not in any plan"],
              ]}
            />
            {service.description && <p className="mt-4 text-sm text-muted-foreground">{service.description}</p>}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
