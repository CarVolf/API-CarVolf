import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BrandLogo } from "@/components/brand/brand-logo";
import { Skeleton } from "@bms-carvolf/ui/skeleton";
import { RatingForm } from "@/features/ratings/rating-form";
import { ratingPage } from "@bms-carvolf/core/features/ratings/service";
import { formatDate } from "@bms-carvolf/utils/format";
import { limitByIp, RATE_LIMITS, tooManyMessage } from "@bms-carvolf/core/server/rate-limit";

export const metadata: Metadata = { title: "Rate Your Visit", robots: { index: false, follow: false } };

/** Public page behind the rating link and QR a garage shares. No login. */
export default function RatePage({ params }: PageProps<"/r/[token]">) {
  return (
    <div className="flex flex-1 flex-col bg-background">
      <main className="mx-auto flex w-full max-w-md flex-col gap-6 px-4 py-8">
        <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
          <Rate params={params} />
        </Suspense>
        <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
          Powered by <BrandLogo className="w-20" />
        </div>
      </main>
    </div>
  );
}

async function Rate({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const allowed = await limitByIp("public-rating", RATE_LIMITS.publicVehicleIp);
  if (!allowed.allowed) {
    return (
      <section role="alert" className="rounded-xl border border-border bg-card p-5">
        <h1 className="text-sm font-medium">Rating Unavailable</h1>
        <p className="mt-1 text-sm text-muted-foreground">{tooManyMessage(allowed.retryAfter, "requests from this network")}</p>
      </section>
    );
  }
  const p = await ratingPage(token);
  if (!p) notFound();
  return (
    <>
      <section className="flex items-center gap-4 rounded-xl border border-border bg-card p-5">
        {/* eslint-disable-next-line @next/next/no-img-element -- garage icon from storage */}
        <img src={p.icon} alt="" className="size-14 shrink-0 rounded-md border border-border object-contain p-1" />
        <div className="min-w-0">
          <h1 className="text-base font-semibold">{p.garageName}</h1>
          <p className="text-sm text-muted-foreground">
            Job ID <span className="font-mono">{p.jobNumber}</span> · {formatDate(p.date)}
          </p>
          {p.vehicle && <p className="text-sm text-muted-foreground">{p.vehicle}</p>}
        </div>
      </section>
      {p.submitted ? (
        <section className="rounded-xl border border-border bg-card p-5">
          <h2 className="text-base font-semibold">Thank you, {p.firstName}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            You rated the service {p.submitted.service} of 5 and the garage {p.submitted.garage} of 5.
          </p>
        </section>
      ) : p.closed ? (
        <section role="status" className="rounded-xl border border-border bg-card p-5">
          <h2 className="text-base font-semibold">This Link Has Expired</h2>
          <p className="mt-1 text-sm text-muted-foreground">Rating links work for one day. Ask {p.garageName} to send a new one.</p>
        </section>
      ) : (
        <RatingForm token={token} firstName={p.firstName} />
      )}
    </>
  );
}
