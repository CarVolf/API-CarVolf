import type { Metadata } from "next";
import { formatMobile } from "@/lib/validation";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AlertsForm } from "@/features/settings/alerts-form";
import { CompanyForm } from "@/features/settings/company-form";
import { DocumentsForm } from "@/features/settings/documents-form";
import { PartsMaster } from "@/features/settings/parts-master";
import { getSettingsData } from "@/features/settings/queries";
import { TaxRatesTable } from "@/features/settings/tax-rates";
import { WorkflowForm } from "@/features/settings/workflow-form";
import { can } from "@/lib/access";
import { requireModule } from "@/server/auth/session";
import { SectionTabs } from "@/components/layout/section-tabs";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const ctx = await requireModule("settings");
  const data = await getSettingsData();
  const c = data.company;
  const gstinRequest = data.pending.gstin;
  const canEdit = can(ctx.access, "settings", "edit");
  const canConfigure = can(ctx.access, "settings", "settings");

  return (
    <>
      <PageHeader title="Settings" description="Company details, service workflow, GST rates, document numbering, part categories and alerts for this garage." />
      <SectionTabs entry="settings" access={ctx.access} label="Settings" />
      <Tabs defaultValue="company">
        <TabsList>
          <TabsTrigger value="company">Company</TabsTrigger>
          <TabsTrigger value="workflow">Workflow</TabsTrigger>
          <TabsTrigger value="tax">Tax</TabsTrigger>
          <TabsTrigger value="numbering">Numbering</TabsTrigger>
          <TabsTrigger value="documents">Documents</TabsTrigger>
          <TabsTrigger value="parts">Parts Master</TabsTrigger>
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

        <TabsContent value="workflow" className="mt-4">
          <WorkflowForm defaults={data.workflow} inPlan={data.workflowInPlan} canEdit={canConfigure} />
        </TabsContent>

        <TabsContent value="tax" className="mt-4">
          <TaxRatesTable rows={data.rates} canEdit={canConfigure} />
        </TabsContent>

        <TabsContent value="numbering" className="mt-4 flex flex-col gap-3">
          <p className="txt-compact-small text-ui-fg-subtle">
            Numbers are issued in order and never reused. Invoice, payment memo and receipt series restart each financial year; work orders and gate passes each calendar year.
          </p>
          <div className="overflow-hidden rounded-card hairline border-ui-border-base bg-ui-bg-base">
            <Table label="Document numbering">
              <TableHeader>
                <TableRow>
                  <TableHead>Document</TableHead>
                  <TableHead>Format</TableHead>
                  <TableHead>Current Period</TableHead>
                  <TableHead>Next Number</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.numbering.map((n) => (
                  <TableRow key={n.kind}>
                    <TableCell>{n.label}</TableCell>
                    <TableCell className="font-mono whitespace-nowrap text-ui-fg-subtle">{n.example}</TableCell>
                    <TableCell className="txt-numeric">{n.period || "Lifetime"}</TableCell>
                    <TableCell className="font-mono whitespace-nowrap">{n.nextNumber}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        <TabsContent value="documents" className="mt-4">
          <Card>
            <CardContent>
              <DocumentsForm defaults={data.documents} canEdit={canConfigure} />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="parts" className="mt-4">
          <PartsMaster categories={data.parts.categories} brands={data.parts.brands} shared={data.parts.shared} canEdit={canConfigure} />
        </TabsContent>

        <TabsContent value="alerts" className="mt-4">
          <AlertsForm defaults={data.alerts} canEdit={canConfigure} />
        </TabsContent>
      </Tabs>
    </>
  );
}
