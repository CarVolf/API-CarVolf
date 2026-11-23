import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DetailList } from "@/components/layout/detail-list";
import { PageHeader } from "@/components/layout/page-header";
import { StatusBadge } from "@/components/carvolf/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getStaff, staffFormOptions } from "@/features/staff/queries";
import { canManageRole } from "@/features/staff/rules";
import { EMPLOYMENT_TYPE_LABELS } from "@/features/staff/schemas";
import { StaffProfileActions } from "@/features/staff/staff-actions";
import { StaffPermissions } from "@/features/staff/staff-permissions";
import { ADMIN_ROLE_KEY } from "@/features/staff/rules";
import { can, sanitizeOverrides, sanitizePermissions, staffPermissions } from "@/lib/access";
import { formatDate, formatINR, formatRelativeDate } from "@/lib/format";
import { formatMobile } from "@/lib/validation";
import { requireModule } from "@/server/auth/session";
import { loginState, recordStatus } from "@/config/status";

export const metadata: Metadata = { title: "Staff Member" };

export default async function StaffProfilePage({ params, searchParams }: PageProps<"/staff/[id]">) {
  const ctx = await requireModule("staff");
  const { id } = await params;
  const openEdit = (await searchParams).edit === "1";
  const [data, options] = await Promise.all([getStaff(id), staffFormOptions()]);
  if (!data) notFound();
  const s = data.staff;
  const settings = can(ctx.access, "staff", "settings");
  const actor = { permissions: ctx.access.permissions, hasStaffSettings: settings };
  const rights = { settings, assignableRoleIds: options.roles.filter((r) => canManageRole(actor, r.permissions)).map((r) => r.id) };
  const home = data.branches.find((b) => b.isHome) ?? data.branches[0];
  const ec = s.emergencyContact;
  const locked =
    data.roleKey === ADMIN_ROLE_KEY
      ? "Garage Admins always have every right, so the garage can never lock itself out."
      : s.id === ctx.staff.id
        ? "You can't change your own permissions. Ask another admin."
        : null;

  return (
    <>
      <PageHeader back="/staff"
        title={s.name}
        description={[s.employeeCode, data.roleName ?? "No role", s.designation, s.department].filter(Boolean).join(" · ")}
        actions={
          <StaffProfileActions
            openEdit={openEdit}
            staffId={s.id}
            name={s.name}
            status={s.status}
            login={data.login}
            hasEmail={Boolean(s.email)}
            options={options}
            rights={rights}
            can={{
              edit: can(ctx.access, "staff", "edit"),
              delete: can(ctx.access, "staff", "delete") && s.id !== ctx.staff.id,
              access: settings,
              manage: canManageRole(actor, staffPermissions(data.roleKey, data.rolePermissions, s.permissionOverrides)),
            }}
            defaults={{
              name: s.name,
              phone: s.phone ? formatMobile(s.phone) : "",
              email: s.email ?? "",
              roleId: s.roleId ?? "",
              designation: s.designation ?? "",
              department: s.department ?? "",
              branchIds: data.branches.map((b) => b.id),
              homeBranchId: home?.id ?? "",
              joiningDate: s.joiningDate ?? "",
              employmentType: s.employmentType,
              shift: s.shift ?? "",
              reportingToId: s.reportingToId ?? "",
              skills: s.skills.join(", "),
              isDriver: s.isDriver,
              emergencyName: ec?.name ?? "",
              emergencyPhone: ec?.phone ? formatMobile(ec.phone) : "",
              emergencyRelation: ec?.relation ?? "",
              salary: settings && s.salary != null ? String(s.salary / 100) : "",
              status: s.status === "disabled" ? "disabled" : "active",
            }}
          />
        }
      />

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle>Details</CardTitle>
          </CardHeader>
          <CardContent>
            <DetailList
              items={[
                ["Employee Code", <span key="code" className="font-mono">{s.employeeCode}</span>],
                ["Status", <StatusBadge key="status" tone={recordStatus[s.status].color}>{recordStatus[s.status].label}</StatusBadge>],
                ["Mobile", s.phone ? <span key="phone" className="tabular-nums">{formatMobile(s.phone)}</span> : null],
                ["Email", s.email],
                ["Role", data.roleName],
                ["Login", <StatusBadge key="login" tone={loginState[data.login].color}>{loginState[data.login].label}</StatusBadge>],
                ["Designation", s.designation],
                ["Department", s.department],
                ["Branches", data.branches.map((b) => (b.isHome ? `${b.name} (home)` : b.name)).join(", ")],
                ["Reporting Manager", data.manager ? <Link key="mgr" href={`/staff/${data.manager.id}`} className="text-primary hover:underline">{data.manager.name}</Link> : null],
                ["Joining Date", s.joiningDate ? formatDate(s.joiningDate) : null],
                ["Employment Type", EMPLOYMENT_TYPE_LABELS[s.employmentType]],
                ["Shift", s.shift],
                ["Driver", s.isDriver ? "Yes" : "No"],
                ["Skills", s.skills.length ? s.skills.join(", ") : null],
                ["Emergency Contact", ec ? [ec.name, ec.relation, formatMobile(ec.phone)].filter(Boolean).join(" · ") : null],
                ...(settings ? ([["Monthly Salary", s.salary != null ? <span key="salary" className="tabular-nums">{formatINR(s.salary / 100)}</span> : null]] as [string, React.ReactNode][]) : []),
                ["Added", formatDate(s.createdAt)],
              ]}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Recent Activity</CardTitle>
          </CardHeader>
          <CardContent>
            {data.activity.length === 0 ? (
              <p className="text-sm text-muted-foreground">No changes recorded yet.</p>
            ) : (
              <ol className="flex flex-col gap-3">
                {data.activity.map((a) => (
                  <li key={a.id} className="text-sm">
                    <p className="text-foreground">{a.summary}</p>
                    <p className="text-xs text-muted-foreground">
                      {a.actor} · {formatRelativeDate(a.at)}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>
      </div>

      {settings && data.roleKey && (
        <Card className="mt-4">
          <CardHeader>
            <CardTitle>Permissions</CardTitle>
          </CardHeader>
          <CardContent>
            <StaffPermissions
              key={JSON.stringify(s.permissionOverrides ?? null)}
              staffId={s.id}
              name={s.name}
              roleName={data.roleName ?? "their"}
              rolePermissions={sanitizePermissions(data.rolePermissions)}
              overrides={sanitizeOverrides(s.permissionOverrides)}
              modules={ctx.access.modules}
              locked={locked}
            />
          </CardContent>
        </Card>
      )}
    </>
  );
}
