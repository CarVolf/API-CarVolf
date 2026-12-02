import type { Metadata } from "next";
import { Wrench } from "lucide-react";
import { EmptyState } from "@/components/layout/empty-state";
import { StatusBadge } from "@/components/carvolf/status-badge";
import { Card, CardDescription, CardHeader, CardTitle } from "@bms-carvolf/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@bms-carvolf/ui/table";
import { getGarageServices } from "@/features/platform/garages/queries";
import { formatDuration, formatINR } from "@bms-carvolf/utils/format";
import { visibilityState } from "@/config/status";

export const metadata: Metadata = { title: "Garage Services" };

export default async function GarageServicesPage({ params }: PageProps<"/admin/garages/[id]/services">) {
  const { id } = await params;
  const rows = await getGarageServices(id);
  return (
    <Card className="gap-0 py-0">
      <CardHeader className="py-4">
        <CardTitle>Service Catalogue</CardTitle>
        <CardDescription>Read-only. The garage edits prices and adds its own services from Settings.</CardDescription>
      </CardHeader>
      {rows.length === 0 ? (
        <EmptyState icon={Wrench} title="No services" description="This garage offers no services yet." />
      ) : (
        <Table label="Services">
          <TableHeader>
            <TableRow className="border-t">
              <TableHead>Service</TableHead>
              <TableHead>Category</TableHead>
              <TableHead className="text-right">Time</TableHead>
              <TableHead className="text-right">Price</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((s) => (
              <TableRow key={s.id}>
                <TableCell>
                  {s.name}
                  {s.custom && <span className="text-xs text-muted-foreground"> · own service</span>}
                </TableCell>
                <TableCell>{s.category ?? "—"}</TableCell>
                <TableCell className="text-right tabular-nums whitespace-nowrap">{formatDuration(s.minutes)}</TableCell>
                <TableCell className="text-right tabular-nums whitespace-nowrap">{formatINR(s.price / 100)}</TableCell>
                <TableCell><StatusBadge tone={visibilityState[s.isActive ? "public" : "hidden"].color}>{visibilityState[s.isActive ? "public" : "hidden"].label}</StatusBadge></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Card>
  );
}
