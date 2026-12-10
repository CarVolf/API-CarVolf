import { Suspense } from "react";
import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { BrandLogo } from "@/components/brand/brand-logo";
import { UnsubscribeButton } from "@/features/platform/owner-emails/unsubscribe-button";
import { db } from "@bms-carvolf/core/server/db";
import { garage } from "@bms-carvolf/database/schema";
import { validUnsubscribe } from "@bms-carvolf/core/server/email/unsubscribe";

export const metadata: Metadata = { title: "Unsubscribe", robots: { index: false, follow: false } };

/** Public: from the link at the bottom of CarVolf's offer emails. Asks before unsubscribing. */
export default function UnsubscribePage({ searchParams }: PageProps<"/unsubscribe">) {
  return (
    <div className="flex flex-1 flex-col bg-background">
      <main className="mx-auto flex w-full max-w-md flex-col gap-6 px-4 py-10">
        <BrandLogo className="w-36" eager />
        <Suspense fallback={null}>
          <Unsubscribe searchParams={searchParams} />
        </Suspense>
      </main>
    </div>
  );
}

async function Unsubscribe({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const g = typeof sp.g === "string" ? sp.g : "";
  const s = typeof sp.s === "string" ? sp.s : "";
  const ok = /^[0-9a-f-]{36}$/i.test(g) && validUnsubscribe(g, s);
  const [row] = ok ? await db.select({ name: garage.name }).from(garage).where(eq(garage.id, g)) : [];
  if (!row) {
    return (
      <section className="rounded-xl border border-border bg-card p-5" role="alert">
        <h1 className="text-base font-semibold">Link not valid</h1>
        <p className="mt-1 text-sm text-muted-foreground">Use the unsubscribe link from the latest CarVolf offer email.</p>
      </section>
    );
  }
  return (
    <section className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
      <div>
        <h1 className="text-base font-semibold">Stop offers for {row.name}?</h1>
        <p className="mt-1 text-sm text-muted-foreground">You&apos;ll still get account emails: invites, password resets and notices about your garage.</p>
      </div>
      <UnsubscribeButton garageId={g} signature={s} />
    </section>
  );
}
