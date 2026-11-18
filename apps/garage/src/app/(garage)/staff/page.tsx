import type { Metadata } from "next";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { ExportCsvButton } from "@/components/data-table/export-button";
import { Pagination } from "@/components/data-table/pagination";
import { TableToolbar } from "@/components/data-table/table-toolbar";
import { UrlSelectFilter } from "@/components/data-table/url-select-filter";
import { PageHeader } from "@/components/layout/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getStaffHeadcount, listStaff, STAFF_SORT, staffFormOptions } from "@/features/staff/queries";
import { atStaffLimit, canManageRole } from "@/features/staff/rules";
import { LOGIN_STATE_LABELS, LOGIN_STATES, STAFF_STATUS_LABELS, STAFF_STATUSES } from "@/features/staff/schemas";
import { AddStaffButton } from "@/features/staff/staff-actions";
import { StaffTable } from "@/features/staff/staff-table";
import { can } from "@/lib/access";
import { parseListParams } from "@/lib/list-params";
import { requireModule } from "@/server/auth/session";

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
  const actor = { permissions: ctx.access.permissions, hasStaffSettings: settings };
  const rights = { settings, assignableRoleIds: options.roles.filter((r) => canManageRole(actor, r.permissions)).map((r) => r.id) };
  const headline = [
    head.maxStaff != null ? `${head.active} / ${head.maxStaff} staff` : `${head.active} active staff`,
    head.planName ? `${head.planName} plan` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      <PageHeader
        title="Staff"
        description={headline}
        actions={
          <>
            <ExportCsvButton href="/staff/export" params={sp} access={ctx.access} module="staff" />
            {settings && (
              <Link href="/staff/roles" className={buttonVariants({ variant: "secondary" })}>
                <ShieldCheck />
                Roles & Permissions
              </Link>
            )}
            {canCreate && <AddStaffButton options={options} rights={rights} disabled={atLimit} />}
          </>
        }
      />
      {canCreate && atLimit && (
        <div role="status" className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-card hairline border-ui-tag-orange-border bg-ui-tag-orange-bg px-4 py-3 txt-compact-small text-ui-tag-orange-text">
          <span>
            Your {head.planName ?? "current"} plan allows {head.maxStaff} active staff. Upgrade the plan or deactivate someone to add more.
          </span>
          <Link href="/subscription" className="txt-compact-small-plus underline underline-offset-2">
            View Plans
          </Link>
        </div>
      )}
      <Card className="gap-0 py-0">
        <TableToolbar placeholder="Name, employee code, phone or email">
          <UrlSelectFilter param="role" label="Role" options={options.roles.map((r) => ({ value: r.id, label: r.name }))} />
          <UrlSelectFilter param="status" label="Status" options={STAFF_STATUSES.map((s) => ({ value: s, label: STAFF_STATUS_LABELS[s] }))} />
          <UrlSelectFilter param="login" label="Login" options={LOGIN_STATES.map((s) => ({ value: s, label: LOGIN_STATE_LABELS[s] }))} />
        </TableToolbar>
        <StaffTable
          rows={rows}
          filtered={Boolean(params.q || filters.roleId || filters.status || filters.login)}
          canCreate={canCreate}
          createAction={<AddStaffButton options={options} rights={rights} disabled={atLimit} variant="secondary" />}
        />
        <Pagination total={total} page={params.page} size={params.size} />
      </Card>
    </>
  );
}
