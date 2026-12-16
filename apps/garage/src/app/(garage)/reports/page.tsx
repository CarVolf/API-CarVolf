import { redirect } from "next/navigation";
import { visibleReports } from "@bms-carvolf/core/features/reports/reports";
import { getInventorySettings } from "@bms-carvolf/core/features/settings/settings-store";
import { requireModule } from "@bms-carvolf/core/server/auth/session";

/** /reports opens the first report this person can see. */
export default async function ReportsPage() {
  const ctx = await requireModule("reports");
  const first = visibleReports(ctx.access, await getInventorySettings(ctx.garage.id))[0];
  // Reports · View without View on any report's source module: nothing to show.
  if (!first) redirect("/no-access?module=reports");
  redirect(`/reports/${first.key}`);
}
