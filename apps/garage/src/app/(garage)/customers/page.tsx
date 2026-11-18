import type { Metadata } from "next";
import { ExportCsvButton } from "@/components/data-table/export-button";
import { Pagination } from "@/components/data-table/pagination";
import { TableToolbar } from "@/components/data-table/table-toolbar";
import { UrlSelectFilter } from "@/components/data-table/url-select-filter";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/layout/stat-card";
import { Card } from "@/components/ui/card";
import { AddCustomerButton } from "@/features/customers/customer-actions-bar";
import { CustomersTable } from "@/features/customers/customers-table";
import { CUSTOMER_SORT, customerStats, listCustomers } from "@/features/customers/queries";
import { CUSTOMER_TYPE_LABELS, CUSTOMER_TYPES } from "@/features/customers/schemas";
import { getLocationOptions } from "@/features/master/locations";
import { can } from "@/lib/access";
import { parseListParams } from "@/lib/list-params";
import { requireModule } from "@/server/auth/session";
import { SectionTabs } from "@/components/layout/section-tabs";

export const metadata: Metadata = { title: "Customers" };

export default async function CustomersPage({ searchParams }: PageProps<"/customers">) {
  const ctx = await requireModule("customers");
  const sp = await searchParams;
  const params = parseListParams(sp, CUSTOMER_SORT);
  const type = typeof sp.type === "string" ? sp.type : undefined;
  const [{ rows, total }, stats, locations] = await Promise.all([listCustomers(params, { type }), customerStats(), getLocationOptions()]);
  const canCreate = can(ctx.access, "customers", "create");

  return (
    <>
      <PageHeader
        title="Customers"
        description="Everyone who has brought a vehicle to this garage."
        actions={
          <>
            <ExportCsvButton href="/customers/export" params={sp} access={ctx.access} module="customers" />
            {canCreate && <AddCustomerButton locations={locations} defaultOpen={sp.new === "1"} />}
          </>
        }
      />
      <SectionTabs entry="records" access={ctx.access} label="Vehicles & Customers" />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-3">
        <StatCard label="Total Customers" value={stats.total} />
        <StatCard label="In Workshop Now" value={stats.inWorkshop} />
        <StatCard label="Multi-Vehicle" value={stats.multiVehicle} />
      </div>
      <Card className="gap-0 py-0">
        <TableToolbar placeholder="Name, mobile, code or registration">
          <UrlSelectFilter param="type" label="Type" options={CUSTOMER_TYPES.map((t) => ({ value: t, label: CUSTOMER_TYPE_LABELS[t] }))} />
        </TableToolbar>
        <CustomersTable rows={rows} filtered={Boolean(params.q || type)} canCreate={canCreate} createAction={<AddCustomerButton locations={locations} variant="secondary" />} />
        <Pagination total={total} page={params.page} size={params.size} />
      </Card>
    </>
  );
}
