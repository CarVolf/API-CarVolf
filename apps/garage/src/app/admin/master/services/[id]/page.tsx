import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Pagination } from "@/components/data-table/pagination";
import { TableToolbar } from "@/components/data-table/table-toolbar";
import { UrlSelectFilter } from "@/components/data-table/url-select-filter";
import { DetailList } from "@/components/layout/detail-list";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatRate } from "@/features/platform/masters/schemas";
import { getService, listGarageOverrides, listPlanColumns, listServiceCategories, OVERRIDE_SORT } from "@/features/platform/masters/service-queries";
import { EditServiceButton, GarageOverrides } from "@/features/platform/masters/service-ui";
import { formatDuration, formatINR, formatNumber } from "@/lib/format";
import { parseListParams } from "@/lib/list-params";
import { requirePlatform } from "@/server/auth/session";
import { masterStatus } from "@/config/status";

export const metadata: Metadata = { title: "Master Service" };

export default async function MasterServicePage({ params, searchParams }: PageProps<"/admin/master/services/[id]">) {
  await requirePlatform("service_master");
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const service = await getService(id);
  if (!service) notFound();
  const list = parseListParams(sp, OVERRIDE_SORT);
  const changedOnly = sp.changed === "1";
  const [{ rows, total }, plans, categories] = await Promise.all([
    listGarageOverrides(service, list, { changedOnly }),
    listPlanColumns(),
    listServiceCategories(),
  ]);
  const inPlans = plans.filter((p) => service.planIds.includes(p.id)).map((p) => p.name);

  return (
    <>
      <PageHeader
        title={service.name}
        description={service.categoryName}
        actions={
          <>
            <Button variant="transparent" nativeButton={false} render={<Link href="/admin/master/services" />}>
              <ArrowLeft />
              Service Master
            </Button>
            <EditServiceButton row={service} categories={categories} />
          </>
        }
      />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card className="order-2 gap-0 py-0 lg:order-1">
          <div className="flex flex-wrap items-baseline justify-between gap-2 px-4 pt-4">
            <h2 className="h3-core">Garage Overrides</h2>
            <p className="txt-compact-small text-ui-fg-subtle">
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
                ["Default Price", <span key="price" className="txt-numeric">{formatINR(service.defaultPrice / 100)}</span>],
                ["Time", formatDuration(service.defaultMinutes)],
                ["GST", formatRate(service.taxRate)],
                ["SAC", <span key="sac" className="font-mono">{service.sacCode ?? "—"}</span>],
                ["Status", <Badge key="status" color={masterStatus[service.status].color}>{masterStatus[service.status].label}</Badge>],
                ["Plans", inPlans.length ? inPlans.join(", ") : "Not in any plan"],
              ]}
            />
            {service.description && <p className="mt-4 txt-small text-ui-fg-subtle">{service.description}</p>}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
