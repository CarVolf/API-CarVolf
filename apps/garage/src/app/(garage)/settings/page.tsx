import { NumberingForm } from "@/features/settings/numbering-form";
import { PageTabs } from "@/components/layout/page-tabs";
import type { Metadata } from "next";
import { formatMobile } from "@/lib/validation";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent } from "@/components/ui/card";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AlertsForm } from "@/features/settings/alerts-form";
import { CompanyForm } from "@/features/settings/company-form";
import { DocumentsForm } from "@/features/settings/documents-form";
import { getSettingsData } from "@/features/settings/queries";
import { TaxRatesTable } from "@/features/settings/tax-rates";
import { WorkflowForm } from "@/features/settings/workflow-form";
import { can } from "@/lib/access";
import { requireModule } from "@/server/auth/session";
import { servicePartsSettings } from "@/features/service-parts/queries";
import { ServicePartsTab } from "@/features/service-parts/service-parts-tab";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const ctx = await requireModule("settings");
  const [data, serviceParts] = await Promise.all([getSettingsData(), servicePartsSettings(ctx)]);
  const c = data.company;
  const gstinRequest = data.pending.gstin;
  const canEdit = can(ctx.access, "settings", "edit");
  const canConfigure = can(ctx.access, "settings", "settings");

  return (
    <>
      <PageHeader title="Settings" description="Company, GST, service parts, documents and alerts." />
      <PageTabs section="settings" access={ctx.access} label="Settings" />
      <Tabs defaultValue="company">
        <TabsList>
          <TabsTrigger value="company">Company</TabsTrigger>
          {/* Service workflow (Check-In, Inspections, QC) is set by CarVolf, in support mode only. */}
          {ctx.support && <TabsTrigger value="workflow">Workflow</TabsTrigger>}
          <TabsTrigger value="tax">Tax</TabsTrigger>
          <TabsTrigger value="service-parts">Service Parts</TabsTrigger>
          {ctx.support && <TabsTrigger value="numbering">Numbering</TabsTrigger>}
          <TabsTrigger value="documents">Documents</TabsTrigger>
          <TabsTrigger value="alerts">Alerts</TabsTrigger>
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

        <TabsContent value="tax" className="mt-4">
          <TaxRatesTable rows={data.rates} canEdit={canConfigure} />
        </TabsContent>

        <TabsContent value="service-parts" className="mt-4">
          <ServicePartsTab services={serviceParts.services} parts={serviceParts.parts} canEdit={canConfigure} />
        </TabsContent>

        {ctx.support && (
          <TabsContent value="numbering" className="mt-4 flex flex-col gap-3">
            <p className="text-sm text-muted-foreground">
              CarVolf Super Admin only. Each series issues numbers in order and never reuses one; the next number must be above every number already used with that prefix.
            </p>
            <NumberingForm rows={data.numbering} garageCode={ctx.garage.code} />
          </TabsContent>
        )}

        <TabsContent value="documents" className="mt-4">
          <Card>
            <CardContent>
              <DocumentsForm defaults={data.documents} canEdit={canConfigure} />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="alerts" className="mt-4">
          <AlertsForm defaults={data.alerts} canEdit={canConfigure} />
        </TabsContent>
      </Tabs>
    </>
  );
}
