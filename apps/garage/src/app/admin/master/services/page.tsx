import type { Metadata } from "next";
import { Building2, Layers, List, SlidersHorizontal } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/layout/stat-card";
import { Card } from "@bms-carvolf/ui/card";
import { MasterTabs } from "@/features/platform/masters/master-tabs";
import { listCatalogue, listServiceCategories, partTypeOptions, serviceScopeSummary } from "@bms-carvolf/core/features/platform/masters/service-queries";
import { CatalogueTable, CategoryList, ScopeFilters, type ScopeKind } from "@/features/platform/masters/service-master-ui";
import { AddServiceButton } from "@/features/platform/masters/service-ui";
import { formatNumber } from "@bms-carvolf/utils/format";
import { requirePlatform } from "@bms-carvolf/core/server/auth/session";
import { DeleteAllButton } from "@/features/platform/masters/delete-all-ui";
import { ImportButton } from "@/features/platform/masters/import-ui";

/** Imports run every row of a file in one server action (up to 2,000 rows). */
export const maxDuration = 300;

export const metadata: Metadata = { title: "Service Master" };

const str = (v: string | string[] | undefined) => (typeof v === "string" && v ? v : undefined);
const garagesLabel = (n: number) => `${formatNumber(n)} ${n === 1 ? "garage" : "garages"}`;

export default async function ServiceMasterPage({ searchParams }: PageProps<"/admin/master/services">) {
  await requirePlatform("service_master");
  const sp = await searchParams;
  const q = str(sp.q);
  const raw = { stateId: str(sp.state), garageId: str(sp.garage) };
  const [categories, partTypes] = await Promise.all([listServiceCategories(), partTypeOptions()]);
  const category = categories.find((c) => c.id === str(sp.category));
  const [summary, rows] = await Promise.all([serviceScopeSummary(raw), listCatalogue({ categoryId: category?.id, q }, raw)]);
  const totalServices = categories.reduce((n, c) => n + c.services, 0);

  const scope: ScopeKind = summary.garage
    ? { kind: "garage", id: summary.garage.value, label: summary.garage.label }
    : summary.state
      ? { kind: "state", label: summary.state.label }
      : { kind: "all", label: "All garages" };
  const scopeLine =
    scope.kind === "garage"
      ? `${summary.garage!.label} (${summary.garage!.code}): its own price and time are shown, with the master underneath where they differ. Reset puts a service back to the master.`
      : scope.kind === "state"
        ? `${garagesLabel(summary.garageCount)} in ${scope.label}; ${formatNumber(summary.customised)} set their own price or time on at least one service. Editing a service changes the master default only.`
        : `Master defaults for all ${garagesLabel(summary.garageCount)}. Garages keep their own price and time once they change it; editing here changes the default for new garages and new services.`;
  const caption = scope.kind === "garage" ? scope.label : scope.kind === "state" ? `Master defaults · ${garagesLabel(summary.garageCount)} in ${scope.label}` : `Master defaults · ${garagesLabel(summary.garageCount)}`;

  return (
    <>
      <PageHeader
        title="Service Master"
        description="Service categories and the services under each, offered across garages. Garages follow their plan unless customised."
      />
      <MasterTabs
        actions={<>
          <DeleteAllButton kind="services" />
          <ImportButton kind="services" />
          <AddServiceButton categories={categories} partTypes={partTypes} defaultCategoryId={category?.id} />
        </>}
      />
      <div className="mb-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Categories" value={categories.length} icon={Layers} />
        <StatCard label="Services" value={totalServices} icon={List} />
        <StatCard label="Garages Onboarded" value={summary.garageCount} icon={Building2} hint={scope.kind === "all" ? undefined : scope.label} />
        <StatCard label="Customised Garages" value={summary.customised} icon={SlidersHorizontal} hint="Own price or time on a service" />
      </div>
      <Card className="mb-4 px-6">
        <ScopeFilters states={summary.states} garages={summary.garages} summary={scopeLine} />
      </Card>
      <div className="grid items-start gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
        <Card size="sm" className="px-2">
          <CategoryList categories={categories} activeId={category?.id} />
        </Card>
        <Card className="gap-0 overflow-hidden py-0">
          <CatalogueTable rows={rows} categories={categories} partTypes={partTypes} scope={scope} heading={category?.name ?? "All Services"} caption={caption} searching={Boolean(q)} oneCategory={Boolean(category)} />
        </Card>
      </div>
    </>
  );
}
