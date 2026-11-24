import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { asc, desc, eq, isNull } from "drizzle-orm";
import { PageHeader } from "@/components/layout/page-header";
import { PageTabs } from "@/components/layout/page-tabs";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { OwnerEmailComposer } from "@/features/platform/owner-emails/composer";
import { OWNER_EMAIL_KIND_LABELS, type OwnerEmailKindKey } from "@/features/platform/owner-emails/schemas";
import { garageAppUrl } from "@/env";
import { formatDateTime, formatNumber } from "@/lib/format";
import { db } from "@/server/db";
import { garage, ownerEmail, plan, user } from "@/server/db/schema";
import { requirePlatform } from "@/server/auth/session";

export const metadata: Metadata = { title: "Owner Emails" };

const AUDIENCE_LABEL = (a: unknown) => {
  const x = (a ?? {}) as { type?: string; statuses?: string[]; planIds?: string[]; garageIds?: string[] };
  if (x.type === "status") return `Status: ${x.statuses?.join(", ")}`;
  if (x.type === "plan") return `${x.planIds?.length ?? 0} plan${x.planIds?.length === 1 ? "" : "s"}`;
  if (x.type === "garages") return `${x.garageIds?.length ?? 0} garage${x.garageIds?.length === 1 ? "" : "s"}`;
  return "All garages";
};

/** Super Admin: emails from CarVolf to Garage Admins, and what was sent before. */
export default async function OwnerEmailsPage() {
  const ctx = await requirePlatform("garages");
  if (ctx.platform.role !== "super_admin") redirect("/admin");
  const [garages, plans, history] = await Promise.all([
    db.select({ id: garage.id, name: garage.name, code: garage.code, status: garage.status }).from(garage).where(isNull(garage.deletedAt)).orderBy(asc(garage.name)),
    db.select({ id: plan.id, name: plan.name }).from(plan).where(eq(plan.isActive, true)).orderBy(asc(plan.sortOrder)),
    db
      .select({ id: ownerEmail.id, kind: ownerEmail.kind, subject: ownerEmail.subject, audience: ownerEmail.audience, recipients: ownerEmail.recipients, sent: ownerEmail.sent, failed: ownerEmail.failed, by: user.name, at: ownerEmail.createdAt })
      .from(ownerEmail)
      .leftJoin(user, eq(user.id, ownerEmail.sentBy))
      .orderBy(desc(ownerEmail.createdAt))
      .limit(50),
  ]);

  return (
    <>
      <PageHeader title="Owner Emails" description="Updates, approval notices, offers and password reset links for Garage Admins." />
      <PageTabs tabs={[{ href: "/admin/emails", label: "Owner Emails" }]} label="Owner Emails" />
      <div className="flex flex-col gap-4">
        <OwnerEmailComposer garages={garages} plans={plans} appUrl={garageAppUrl()} />
        <Card className="gap-0 py-0">
          <CardHeader className="py-4">
            <CardTitle>Sent</CardTitle>
            <CardDescription>The last 50 emails sent from here.</CardDescription>
          </CardHeader>
          {history.length === 0 ? (
            <p className="border-t border-border px-6 py-4 text-sm text-muted-foreground">Nothing sent yet.</p>
          ) : (
            <Table label="Sent owner emails">
              <TableHeader>
                <TableRow className="border-t">
                  <TableHead>Email</TableHead>
                  <TableHead>To</TableHead>
                  <TableHead className="text-right">Sent</TableHead>
                  <TableHead className="text-right">Not Sent</TableHead>
                  <TableHead>When</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {history.map((h) => (
                  <TableRow key={h.id}>
                    <TableCell>
                      <span className="block text-sm font-medium">{h.subject}</span>
                      <span className="block text-xs text-muted-foreground">{OWNER_EMAIL_KIND_LABELS[h.kind as OwnerEmailKindKey] ?? h.kind}</span>
                    </TableCell>
                    <TableCell className="text-sm">{AUDIENCE_LABEL(h.audience)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatNumber(h.sent)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatNumber(h.failed)}</TableCell>
                    <TableCell className="text-sm whitespace-nowrap">
                      {formatDateTime(h.at)}
                      {h.by && <span className="block text-xs text-muted-foreground">{h.by}</span>}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Card>
      </div>
    </>
  );
}
