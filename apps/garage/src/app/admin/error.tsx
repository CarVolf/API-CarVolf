"use client";

import { ErrorPanel, retryOf, type ErrorBoundaryProps } from "../_components/error-panel";

/** Errors inside a console screen; the console navigation stays usable. */
export default function AdminError(props: ErrorBoundaryProps) {
  return <ErrorPanel error={props.error} retry={retryOf(props)} home={{ href: "/admin", label: "Go to Console Home" }} />;
}
