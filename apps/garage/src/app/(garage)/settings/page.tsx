import { NumberingForm } from "@/features/settings/numbering-form";
import { PageTabs } from "@/components/layout/page-tabs";
import type { Metadata } from "next";
import { formatMobile } from "@bms-carvolf/core/lib/validation";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent } from "@bms-carvolf/ui/card";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@bms-carvolf/ui/tabs";
import { AlertsForm } from "@/features/settings/alerts-form";
import { CompanyForm } from "@/features/settings/company-form";
import { getSettingsData } from "@bms-carvolf/core/features/settings/queries";
import { TaxRatesTable } from "@/features/settings/tax-rates";
import { WorkflowForm } from "@/features/settings/workflow-form";
import { InventoryForm } from "@/features/settings/inventory-form";
import { can } from "@bms-carvolf/authorization/access";
import { requireModule } from "@bms-carvolf/core/server/auth/session";
import { listRoles } from "@bms-carvolf/core/features/staff/queries";
import { NewRoleButton, RolesTable } from "@/features/staff/roles-table";
import { BackupsPanel } from "@/features/backup/backups-panel";
import { getBackupsData } from "@bms-carvolf/core/features/backup/queries";
import { DRIVE_RESULTS } from "@bms-carvolf/core/features/backup/constants";
import { SupportCodeCard } from "@/features/settings/support-code-card";

export const metadata: Metadata = { title: "Settings" };

// Backups → Back Up Now and Restore run as server actions of this page and can take minutes.
export const maxDuration = 300;

const TABS = ["company", "workflow", "inventory", "roles", "tax", "numbering", "alerts", "backups", "support"] as const;

export default async function SettingsPage({ searchParams }: PageProps<"/settings">) {
  const ctx = await requireModule("settings");
  // Roles (what each role can open and change) need the staff Settings right, as before in Staff.
  const canManageRoles = can(ctx.access, "staff", "settings");
  // Backups: the settings right to see and run them (docs/security/rbac-permission-matrix.md).
  const canBackups = can(ctx.access, "settings", "settings");
  // Support Access: the garage's own admin issues the code CarVolf support needs; never in support mode.
  const canSupportCode = can(ctx.access, "settings", "settings") && !ctx.support;
  const [data, roles, backups, sp] = await Promise.all([
    getSettingsData(),
    canManageRoles ? listRoles() : Promise.resolve([]),
    canBackups ? getBackupsData(ctx.garage.id) : Promise.resolve(null),
    searchParams,
  ]);
  // ?tab= opens a tab directly (Settings → Roles is linked from role pages).
  const tab = TABS.find((t) => t === sp.tab && (t !== "roles" || canManageRoles) && (t !== "backups" || canBackups) && (t !== "support" || canSupportCode)) ?? "company";
  const c = data.company;
  const gstinRequest = data.pending.gstin;
  const canEdit = can(ctx.access, "settings", "edit");
  const canConfigure = can(ctx.access, "settings", "settings");

  return (
    <>
      <PageHeader title="Settings" description="Company, roles, GST and alerts." />
      <PageTabs section="settings" access={ctx.access} label="Settings" />
      <Tabs defaultValue={tab}>
        <TabsList>
          <TabsTrigger value="company">Company</TabsTrigger>
          {/* Service workflow (Check-In, Inspections, QC) is set by CarVolf, in support mode only. */}
          {ctx.support && <TabsTrigger value="workflow">Workflow</TabsTrigger>}
          <TabsTrigger value="inventory">Inventory</TabsTrigger>
          {canManageRoles && <TabsTrigger value="roles">Roles</TabsTrigger>}
          <TabsTrigger value="tax">Tax</TabsTrigger>
          {ctx.support && <TabsTrigger value="numbering">Numbering</TabsTrigger>}
          <TabsTrigger value="alerts">Alerts</TabsTrigger>
          {canBackups && <TabsTrigger value="backups">Backups</TabsTrigger>}
          {canSupportCode && <TabsTrigger value="support">Support Access</TabsTrigger>}
        </TabsList>

        <TabsContent value="company" className="mt-4">
          <Card>
            <CardContent>
              <CompanyForm
                canEdit={canEdit}
                pendingGstin={gstinRequest ? { requested: String(gstinRequest.requestedValue ?? ""), since: gstinRequest.createdAt } : null}
                defaults={{
                  legalName: c.legalName ?? "",
                  gstin: c.gstin ?? "",
                  pan: c.pan ?? "",
                  phone: c.phone ? formatMobile(c.phone) : "",
                  email: c.email ?? "",
                  website: c.website ?? "",
                }}
              />
            </CardContent>
          </Card>
        </TabsContent>

        {ctx.support && (
          <TabsContent value="workflow" className="mt-4">
            <WorkflowForm defaults={data.workflow} inPlan={data.workflowInPlan} canEdit={canConfigure} />
          </TabsContent>
        )}

        {/* Stock quantity tracking: the garage's admin or CarVolf Super Admin (support mode). */}
        <TabsContent value="inventory" className="mt-4">
          <InventoryForm defaults={data.inventory} canEdit={canConfigure} />
        </TabsContent>

        <TabsContent value="tax" className="mt-4">
          <TaxRatesTable rows={data.rates} canEdit={canConfigure} />
        </TabsContent>

        {canManageRoles && (
          <TabsContent value="roles" className="mt-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">What each role can open and change. Pick a role for each person in Staff.</p>
              <NewRoleButton roles={roles.map((r) => ({ id: r.id, name: r.name }))} />
            </div>
            <Card className="gap-0 py-0">
              <RolesTable rows={roles} />
            </Card>
          </TabsContent>
        )}

        {ctx.support && (
          <TabsContent value="numbering" className="mt-4 flex flex-col gap-3">
            <p className="text-sm text-muted-foreground">
              CarVolf Super Admin only. Each series issues numbers in order and never reuses one; the next number must be above every number already used with that prefix.
            </p>
            <NumberingForm rows={data.numbering} garageCode={ctx.garage.code} />
          </TabsContent>
        )}

        <TabsContent value="alerts" className="mt-4">
          <AlertsForm defaults={data.alerts} canEdit={canConfigure} />
        </TabsContent>

        {backups && (
          <TabsContent value="backups" className="mt-4">
            {/* CarVolf support mode can look but not change or restore: the garage's own admin decides. */}
            <BackupsPanel
              data={backups}
              notice={typeof sp.drive === "string" && sp.drive in DRIVE_RESULTS ? DRIVE_RESULTS[sp.drive as keyof typeof DRIVE_RESULTS] : null}
              garageCode={ctx.garage.code}
              canChange={!ctx.support}
              canDownload={!ctx.support && can(ctx.access, "settings", "export")}
              canRestore={!ctx.support && can(ctx.access, "settings", "delete")}
            />
          </TabsContent>
        )}

        {canSupportCode && (
          <TabsContent value="support" className="mt-4">
            <SupportCodeCard />
          </TabsContent>
        )}
      </Tabs>
    </>
  );
}
