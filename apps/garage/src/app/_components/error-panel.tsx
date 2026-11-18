"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";

/*
 * Shared body for the error.tsx boundaries. Shows a reference the person can quote to
 * support: the server digest (it matches the server log / Sentry event) or, for a browser
 * error, a short id sent to Sentry as a tag. The error message is shown only in development;
 * production never shows messages or stacks.
 */

const sentryOn = Boolean(process.env.NEXT_PUBLIC_SENTRY_DSN) && process.env.NODE_ENV === "production";

function digestOf(error: unknown): string | null {
  return typeof error === "object" && error !== null && "digest" in error && typeof error.digest === "string" ? error.digest : null;
}

export function ErrorPanel({
  error,
  retry,
  home = { href: "/", label: "Go to My Home" },
}: {
  error: unknown;
  retry: () => void;
  home?: { href: string; label: string };
}) {
  const digest = digestOf(error);
  // Browser errors have no digest; they only ever render on the client, so a random id is safe here.
  const [clientRef] = useState(() => (digest ? null : crypto.randomUUID().slice(0, 8)));
  const reference = digest ?? clientRef;

  useEffect(() => {
    // Server errors (with a digest) were already reported by onRequestError.
    if (digest) return;
    if (sentryOn) {
      void import("@sentry/nextjs").then((Sentry) => Sentry.captureException(error, { tags: { error_ref: clientRef ?? "" } }));
    } else if (process.env.NODE_ENV !== "production") {
      console.error(error);
    }
  }, [digest, error, clientRef]);

  const devMessage = process.env.NODE_ENV !== "production" && error instanceof Error ? error.message : null;

  return (
    <div role="alert" className="flex flex-col items-center gap-2 px-6 py-12 text-center">
      <TriangleAlert className="size-10 text-ui-fg-icon" aria-hidden />
      <h1 className="txt-compact-medium-plus text-ui-fg-base">This page couldn&apos;t load</h1>
      <p className="max-w-sm txt-small text-ui-fg-subtle">Try again. If it keeps happening, send the reference below to CarVolf support.</p>
      {devMessage && <p className="max-w-md font-mono txt-compact-xsmall break-words text-ui-fg-error">{devMessage}</p>}
      {reference && (
        <p className="txt-compact-xsmall text-ui-fg-muted">
          Reference <span className="font-mono text-ui-fg-subtle select-all">{reference}</span>
        </p>
      )}
      <div className="mt-2 flex gap-2">
        <Button onClick={() => retry()}>Try Again</Button>
        <Link href={home.href} className={buttonVariants({ variant: "secondary" })}>
          {home.label}
        </Link>
      </div>
    </div>
  );
}

/** Next passes `retry` (preferred) and `reset`; older boundaries only get `reset`. */
export type ErrorBoundaryProps = { error: unknown; retry?: () => void; reset?: () => void };

export function retryOf(props: ErrorBoundaryProps): () => void {
  return props.retry ?? props.reset ?? (() => window.location.reload());
}
