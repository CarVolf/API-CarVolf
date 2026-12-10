import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BrandLogo } from "@/components/brand/brand-logo";
import { Skeleton } from "@bms-carvolf/ui/skeleton";
import { getPublicVehicle } from "@bms-carvolf/core/features/vehicles/queries";
import { vehicleTitle } from "@bms-carvolf/core/features/vehicles/schemas";
import { formatDate } from "@bms-carvolf/utils/format";
import { limitByIp, RATE_LIMITS, tooManyMessage } from "@bms-carvolf/core/server/rate-limit";

export const metadata: Metadata = { title: "Service History", robots: { index: false, follow: false } };

/** Public page behind the windscreen QR sticker. No login; no prices, owner name or phone. */
export default function PublicVehiclePage({ params }: PageProps<"/v/[token]">) {
  return (
    <div className="flex flex-1 flex-col bg-background">
    <main className="mx-auto flex w-full max-w-md flex-col gap-6 px-4 py-8">
      <BrandLogo className="w-36" eager />
      <Suspense fallback={<HistorySkeleton />}>
        <VehicleHistory params={params} />
      </Suspense>
    </main>
    </div>
  );
}

async function VehicleHistory({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  // Public and unauthenticated: slow down anyone walking the token space.
  const allowed = await limitByIp("public-vehicle", RATE_LIMITS.publicVehicleIp);
  if (!allowed.allowed) {
    return (
      <section role="alert" className="rounded-xl border border-border bg-card p-5">
        <h1 className="text-sm font-medium text-foreground">Service History Unavailable</h1>
        <p className="mt-1 text-sm text-muted-foreground">{tooManyMessage(allowed.retryAfter, "requests from this network")}</p>
      </section>
    );
  }
  const v = await getPublicVehicle(token);
  if (!v) notFound();

  return (
    <>
      <section className="rounded-xl border border-border bg-card p-5">
        <p className="text-xs text-muted-foreground">Serviced at {v.garageName}</p>
        <h1 className="mt-1 font-mono text-lg font-semibold text-foreground">{v.registrationNo}</h1>
        <p className="mt-0.5 text-sm text-muted-foreground">{vehicleTitle(v)}</p>
        <dl className="mt-4 border-t border-border pt-3">
          <dt className="text-xs text-muted-foreground">Next Service</dt>
          <dd className="mt-0.5 text-sm font-medium text-foreground">{v.nextServiceDue ? formatDate(v.nextServiceDue) : "Not scheduled"}</dd>
        </dl>
      </section>

      <section className="rounded-xl border border-border bg-card">
        <h2 className="px-4 pt-4 pb-2 text-sm font-medium text-foreground">Recent Visits</h2>
        {v.visits.length === 0 ? (
          <p className="px-4 pb-4 text-sm text-muted-foreground">No visits recorded yet.</p>
        ) : (
          <ol>
            {v.visits.map((j) => (
              <li key={j.id} className="flex items-center justify-between gap-3 border-t border-border px-4 py-2.5 text-sm">
                <span className="text-foreground">{formatDate(j.checkedInAt)}</span>
                <span className="font-mono text-muted-foreground">{j.jobNumber}</span>
              </li>
            ))}
          </ol>
        )}
      </section>
      <p className="text-xs text-muted-foreground">For invoices and service details, contact {v.garageName}.</p>
    </>
  );
}

function HistorySkeleton() {
  return (
    <div role="status" className="flex flex-col gap-4" aria-busy="true" aria-label="Loading service history">
      <Skeleton className="h-36 w-full rounded-xl" />
      <Skeleton className="h-48 w-full rounded-xl" />
    </div>
  );
}
