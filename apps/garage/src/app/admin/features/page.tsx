import type { Metadata } from "next";
import { Building2, Lock } from "lucide-react";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CURRENT_RELEASE } from "@/config/modules";
import { formatNumber } from "@/lib/format";
import { requirePlatform } from "@/server/auth/session";
import { FeaturesPanel } from "@/features/platform/features/features-panel";
import { GarageList } from "@/features/platform/features/garage-list";
import { garageFeatures, listFeatureGarages, overrideSummary } from "@/features/platform/features/queries";
import { groupedModules } from "@/features/platform/features/schemas";

export const metadata: Metadata = { title: "Garage Features" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function FeaturesPage({ searchParams }: PageProps<"/admin/features">) {
  await requirePlatform("features");
  const sp = await searchParams;
  const garageId = typeof sp.garage === "string" && UUID.test(sp.garage) ? sp.garage : null;
  const [garages, selected, summary] = await Promise.all([
    listFeatureGarages(),
    garageId ? garageFeatures(garageId) : Promise.resolve(null),
    garageId ? Promise.resolve(null) : overrideSummary(),
  ]);

  return (
    <>
      <PageHeader title="Garage Features" description="Turn a module on or off for one garage, whatever its plan says. Staff still need the role right to open a module." />
      <div className="grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)] lg:items-start">
        <GarageList garages={garages} selectedId={selected ? selected.garage.id : null} />
        <div className="min-w-0">
          {garageId && !selected ? (
            <div className="rounded-card hairline border-ui-border-base bg-ui-bg-base">
              <EmptyState icon={Building2} title="Garage not found" description="It may have been archived. Pick another garage from the list." />
            </div>
          ) : selected ? (
            <>
              <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="h2-core text-ui-fg-base">{selected.garage.name}</h2>
                <p className="txt-compact-small text-ui-fg-subtle">
                  <span className="font-mono">{selected.garage.code}</span> · {selected.plan ? `${selected.plan.name} plan` : "No live plan: only always-on modules and overrides apply"} ·{" "}
                  {formatNumber(selected.enabled.length)} modules on
                </p>
              </div>
              <FeaturesPanel garage={selected.garage} planName={selected.plan?.name ?? null} rows={selected.rows} />
            </>
          ) : garages.length === 0 ? (
            <div className="rounded-card hairline border-ui-border-base bg-ui-bg-base">
              <EmptyState icon={Building2} title="No garages yet" description="Garages appear here once they are onboarded in Garages." />
            </div>
          ) : (
            <AllGarages summary={summary ?? {}} />
          )}
        </div>
      </div>
    </>
  );
}

function AllGarages({ summary }: { summary: Record<string, { on: number; off: number }> }) {
  return (
    <div className="overflow-hidden rounded-card hairline border-ui-border-base bg-ui-bg-base">
      <Table label="Feature overrides by module" className="caption-top">
        <caption className="px-4 pt-4 pb-2 text-left txt-compact-small text-ui-fg-subtle">
          Garages whose setting differs from their plan. Pick a garage to change one.
        </caption>
        <TableHeader>
          <TableRow>
            <TableHead>Module</TableHead>
            <TableHead className="text-right">Turned On</TableHead>
            <TableHead className="text-right">Turned Off</TableHead>
          </TableRow>
        </TableHeader>
        {groupedModules().map((g) => (
          <TableBody key={g.key}>
            <TableRow className="bg-ui-bg-subtle [tbody_&]:hover:bg-ui-bg-subtle">
              <th scope="colgroup" colSpan={3} className="px-4 py-2 text-left txt-compact-small-plus text-ui-fg-subtle">
                {g.label}
              </th>
            </TableRow>
            {g.modules.map((m) => {
              const s = summary[m.key];
              const locked = "alwaysOn" in m && m.alwaysOn;
              return (
                <TableRow key={m.key}>
                  <TableCell>
                    <span className="flex flex-wrap items-center gap-2">
                      {m.label}
                      {m.release > CURRENT_RELEASE && <Badge>Release {m.release}</Badge>}
                      {locked && (
                        <span className="flex items-center gap-1 txt-compact-xsmall text-ui-fg-muted">
                          <Lock className="size-3.5" aria-hidden />
                          Always On
                        </span>
                      )}
                    </span>
                  </TableCell>
                  <TableCell className="text-right txt-numeric">{locked ? "—" : formatNumber(s?.on ?? 0)}</TableCell>
                  <TableCell className="text-right txt-numeric">{locked ? "—" : formatNumber(s?.off ?? 0)}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        ))}
      </Table>
    </div>
  );
}
