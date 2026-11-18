import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Logo } from "@/components/brand/logo";
import { Skeleton } from "@/components/ui/skeleton";
import { getPublicVehicle } from "@/features/vehicles/queries";
import { vehicleTitle } from "@/features/vehicles/schemas";
import { formatDate } from "@/lib/format";
import { limitByIp, RATE_LIMITS, tooManyMessage } from "@/server/rate-limit";

export const metadata: Metadata = { title: "Service History", robots: { index: false, follow: false } };

/** Public page behind the windscreen QR sticker. No login; no prices, owner name or phone. */
export default function PublicVehiclePage({ params }: PageProps<"/v/[token]">) {
  return (
    <div className="flex flex-1 flex-col bg-ui-bg-subtle">
    <main className="mx-auto flex w-full max-w-md flex-col gap-6 px-4 py-8">
      <Logo className="w-36" eager />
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
      <section role="alert" className="rounded-card hairline border-ui-border-base bg-ui-bg-base p-4">
        <h1 className="txt-compact-medium-plus text-ui-fg-base">Service History Unavailable</h1>
        <p className="mt-1 txt-compact-small text-ui-fg-subtle">{tooManyMessage(allowed.retryAfter, "requests from this network")}</p>
      </section>
    );
  }
  const v = await getPublicVehicle(token);
  if (!v) notFound();

  return (
    <>
      <section className="rounded-card hairline border-ui-border-base bg-ui-bg-base p-4">
        <p className="txt-compact-xsmall text-ui-fg-muted">Serviced at {v.garageName}</p>
        <h1 className="mt-1 font-mono h2-core text-ui-fg-base">{v.registrationNo}</h1>
        <p className="mt-0.5 txt-compact-small text-ui-fg-subtle">{vehicleTitle(v)}</p>
        <dl className="mt-4 hairline-t border-ui-border-base pt-3">
          <dt className="txt-compact-xsmall text-ui-fg-muted">Next Service</dt>
          <dd className="mt-0.5 txt-compact-small-plus text-ui-fg-base">{v.nextServiceDue ? formatDate(v.nextServiceDue) : "Not scheduled"}</dd>
        </dl>
      </section>

      <section className="rounded-card hairline border-ui-border-base bg-ui-bg-base">
        <h2 className="px-4 pt-4 pb-2 txt-compact-medium-plus text-ui-fg-base">Recent Visits</h2>
        {v.visits.length === 0 ? (
          <p className="px-4 pb-4 txt-compact-small text-ui-fg-muted">No visits recorded yet.</p>
        ) : (
          <ol>
            {v.visits.map((j) => (
              <li key={j.id} className="flex items-center justify-between gap-3 hairline-t border-ui-border-base px-4 py-2.5 txt-compact-small">
                <span className="text-ui-fg-base">{formatDate(j.checkedInAt)}</span>
                <span className="font-mono text-ui-fg-subtle">{j.jobNumber}</span>
              </li>
            ))}
          </ol>
        )}
      </section>
      <p className="txt-compact-xsmall text-ui-fg-muted">For invoices and service details, contact {v.garageName}.</p>
    </>
  );
}

function HistorySkeleton() {
  return (
    <div role="status" className="flex flex-col gap-4" aria-busy="true" aria-label="Loading service history">
      <Skeleton className="h-36 w-full rounded-card" />
      <Skeleton className="h-48 w-full rounded-card" />
    </div>
  );
}
