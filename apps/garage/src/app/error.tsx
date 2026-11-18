"use client";

import { Logo } from "@/components/brand/logo";
import { ErrorPanel, retryOf, type ErrorBoundaryProps } from "./_components/error-panel";

/** Errors outside the garage app and the console (sign-in, set password, public pages). */
export default function RootError(props: ErrorBoundaryProps) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-8 bg-ui-bg-subtle p-6">
      <Logo variant="dark" className="w-40" />
      <div className="w-full max-w-md rounded-card hairline border-ui-border-base bg-ui-bg-base">
        <ErrorPanel error={props.error} retry={retryOf(props)} />
      </div>
    </div>
  );
}
