"use client";

import { ErrorPanel, retryOf, type ErrorBoundaryProps } from "../_components/error-panel";

/** Errors inside a garage screen; the sidebar and header stay usable. */
export default function GarageError(props: ErrorBoundaryProps) {
  return <ErrorPanel error={props.error} retry={retryOf(props)} />;
}
