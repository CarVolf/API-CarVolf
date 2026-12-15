import type { Metadata } from "next";
import Link from "next/link";
import { ExportCsvButton } from "@/components/data-table/export-button";
import { Pagination } from "@/components/data-table/pagination";
import { TableToolbar } from "@/components/data-table/table-toolbar";
import { UrlSelectFilter } from "@/components/data-table/url-select-filter";
import { PageHeader } from "@/components/layout/page-header";
import { PageTabs } from "@/components/layout/page-tabs";
import { TabsRow } from "@/components/layout/tabs-row";
import { staffTabs } from "@bms-carvolf/core/features/staff/staff-tabs";
import { Card } from "@bms-carvolf/ui/card";
import { getStaffHeadcount, listStaff, STAFF_SORT, staffFormOptions } from "@bms-carvolf/core/features/staff/queries";
import { ADMIN_ROLE_KEY, atStaffLimit, canManageRole } from "@bms-carvolf/core/features/staff/rules";
import { LOGIN_STATE_LABELS, LOGIN_STATES, STAFF_STATUS_LABELS, STAFF_STATUSES } from "@bms-carvolf/core/features/staff/schemas";
import { AddStaffButton } from "@/features/staff/staff-actions";
import { StaffTable } from "@/features/staff/staff-table";
import { can } from "@bms-carvolf/authorization/access";
import { parseListParams } from "@bms-carvolf/core/lib/list-params";
import { requireModule } from "@bms-carvolf/core/server/auth/session";

export const metadata: Metadata = { title: "Staff" };

const str = (v: string | string[] | undefined) => (typeof v === "string" && v ? v : undefined);

export default async function StaffPage({ searchParams }: PageProps<"/staff">) {
  const ctx = await requireModule("staff");
  const sp = await searchParams;
  const params = parseListParams(sp, STAFF_SORT);
  const filters = { roleId: str(sp.role), status: str(sp.status), login: str(sp.login) };
  const [{ rows, total }, head, options] = await Promise.all([listStaff(params, filters), getStaffHeadcount(), staffFormOptions()]);

  const canCreate = can(ctx.access, "staff", "create");
  const settings = can(ctx.access, "staff", "settings");
  const atLimit = atStaffLimit(head.active, head.maxStaff);
  const actor = { permissions: ctx.access.permissions, isGarageAdmin: ctx.staff?.roleKey === ADMIN_ROLE_KEY };
  const rights = { settings, assignableRoleIds: options.roles.filter((r) => canManageRole(actor, r.permissions)).map((r) => r.id) };
  const headline = [
    head.maxStaff != null ? `${head.active} / ${head.maxStaff} staff` : `${head.active} active staff`,
    head.planName ? `${head.planName} plan` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      <PageHeader title="Staff" description={headline} />
      <PageTabs
        tabs={staffTabs()}
        label="Staff sections"
        actions={
          <>
            <ExportCsvButton href="/staff/export" params={sp} access={ctx.access} module="staff" iconOnly />
            {canCreate && <AddStaffButton options={options} rights={rights} disabled={atLimit} />}
          </>
        }
      />
      {canCreate && atLimit && (
        <div role="status" className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning/30 bg-warning-subtle px-4 py-3 text-sm text-warning-text">
          <span>
            Your {head.planName ?? "current"} plan allows {head.maxStaff} active staff besides Garage Admins. Upgrade the plan or deactivate someone to add more.
          </span>
          <Link href="/subscription" className="text-sm font-medium underline underline-offset-2">
            View Plans
          </Link>
        </div>
      )}
      <TabsRow
        filters={
          <TableToolbar inline placeholder="Name, employee code, phone or email">
            <UrlSelectFilter param="role" label="Role" options={options.roles.map((r) => ({ value: r.id, label: r.name }))} />
            <UrlSelectFilter param="status" label="Status" options={STAFF_STATUSES.map((s) => ({ value: s, label: STAFF_STATUS_LABELS[s] }))} />
            <UrlSelectFilter param="login" label="Login" options={LOGIN_STATES.map((s) => ({ value: s, label: LOGIN_STATE_LABELS[s] }))} />
          </TableToolbar>
        }
      />
      <Card className="gap-0 py-0">
        <StaffTable
          rows={rows}
          filtered={Boolean(params.q || filters.roleId || filters.status || filters.login)}
          canCreate={canCreate}
          createAction={<AddStaffButton options={options} rights={rights} disabled={atLimit} variant="outline" />}
          canEdit={can(ctx.access, "staff", "edit")}
          canDelete={can(ctx.access, "staff", "delete")}
          selfId={ctx.staff.id}
        />
        <Pagination total={total} page={params.page} size={params.size} />
      </Card>
    </>
  );
}
