import type { Metadata } from "next";
import { Pagination } from "@/components/data-table/pagination";
import { TableToolbar } from "@/components/data-table/table-toolbar";
import { UrlSelectFilter } from "@/components/data-table/url-select-filter";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/layout/stat-card";
import { Card } from "@bms-carvolf/ui/card";
import { AdminsTable, InviteAdminButton } from "@/features/platform/admins/admins-ui";
import { ADMIN_SORT, adminFormOptions, adminStats, listAdmins } from "@bms-carvolf/core/features/platform/admins/queries";
import { ADMIN_ROLE_LABELS, ADMIN_ROLES, ADMIN_STATUSES } from "@bms-carvolf/core/features/platform/admins/schemas";
import { parseListParams } from "@bms-carvolf/core/lib/list-params";
import { requirePlatform } from "@bms-carvolf/core/server/auth/session";
import { recordStatus } from "@bms-carvolf/core/config/status";

export const metadata: Metadata = { title: "Admin Users" };

const str = (v: string | string[] | undefined) => (typeof v === "string" && v ? v : undefined);

export default async function AdminUsersPage({ searchParams }: PageProps<"/admin/users">) {
  const ctx = await requirePlatform("admins");
  const sp = await searchParams;
  const params = parseListParams(sp, ADMIN_SORT);
  const filters = { role: str(sp.role), status: str(sp.status) };
  const [{ rows, total }, stats, options] = await Promise.all([listAdmins(params, filters), adminStats(), adminFormOptions()]);
  const canManage = ctx.platform.role === "super_admin";

  return (
    <>
      <PageHeader
        title="Admin Users"
        description={canManage ? "Console access and each Admin's areas." : "Console access. Only Super Admins change it."}
        actions={canManage ? <InviteAdminButton options={options} /> : undefined}
      />
      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Total" value={stats.total} />
        <StatCard label="Super Admins" value={stats.superAdmins} hint="Active" />
        <StatCard label="Admins" value={stats.admins} hint="Active" />
        <StatCard label="Pending Invites" value={stats.invited} />
      </div>
      <Card className="gap-0 py-0">
        <TableToolbar placeholder="Name or email">
          <UrlSelectFilter param="role" label="Role" options={ADMIN_ROLES.map((r) => ({ value: r, label: ADMIN_ROLE_LABELS[r] }))} />
          <UrlSelectFilter param="status" label="Status" options={ADMIN_STATUSES.map((s) => ({ value: s, label: recordStatus[s].label }))} />
        </TableToolbar>
        <AdminsTable rows={rows} filtered={Boolean(params.q || filters.role || filters.status)} canManage={canManage} selfUserId={ctx.user.id} options={options} />
        <Pagination total={total} page={params.page} size={params.size} />
      </Card>
    </>
  );
}
