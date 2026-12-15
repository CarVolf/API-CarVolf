import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { PageHeader } from "@/components/layout/page-header";
import { PageTabs } from "@/components/layout/page-tabs";
import { Card, CardDescription, CardHeader, CardTitle } from "@bms-carvolf/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@bms-carvolf/ui/table";
import { audienceLabel, OWNER_EMAIL_KIND_LABELS, type OwnerEmailKindKey } from "@bms-carvolf/core/features/platform/owner-emails/schemas";
import { formatDateTime, formatNumber } from "@bms-carvolf/utils/format";
import { db } from "@bms-carvolf/core/server/db";
import { ownerEmail, user } from "@bms-carvolf/database/schema";
import { requirePlatform } from "@bms-carvolf/core/server/auth/session";
import { EMAIL_TABS } from "../tabs";

export const metadata: Metadata = { title: "Sent Emails" };

/** Super Admin: the emails sent from Emails, newest first. */
export default async function SentEmailsPage() {
  const ctx = await requirePlatform("garages");
  if (ctx.platform.role !== "super_admin") redirect("/admin");
  const history = await db
    .select({ id: ownerEmail.id, kind: ownerEmail.kind, subject: ownerEmail.subject, audience: ownerEmail.audience, recipients: ownerEmail.recipients, sent: ownerEmail.sent, failed: ownerEmail.failed, by: user.name, at: ownerEmail.createdAt })
    .from(ownerEmail)
    .leftJoin(user, eq(user.id, ownerEmail.sentBy))
    .orderBy(desc(ownerEmail.createdAt))
    .limit(50);

  return (
    <>
      <PageHeader title="Emails" description="Updates, notices and offers from CarVolf." />
      <PageTabs tabs={EMAIL_TABS} label="Emails" />
      <div className="flex flex-col gap-4">
        <Card className="gap-0 py-0">
          <CardHeader className="py-4">
            <CardTitle>Sent</CardTitle>
            <CardDescription>The last 50 emails sent from here.</CardDescription>
          </CardHeader>
          {history.length === 0 ? (
            <p className="border-t border-border px-6 py-4 text-sm text-muted-foreground">Nothing sent yet.</p>
          ) : (
            <Table label="Sent emails">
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
                    <TableCell className="text-sm">{audienceLabel(h.audience)}</TableCell>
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
