"use client";

import { Toaster as Sonner } from "sonner";

/** Toasts for background results only; form errors stay inline. */
export function Toaster() {
  return (
    <Sonner
      position="bottom-right"
      toastOptions={{
        classNames: {
          toast: "!rounded-menu !border-ui-border-base !bg-ui-bg-base !text-ui-fg-base !shadow-elevation-flyout !font-sans",
          description: "!text-ui-fg-subtle",
        },
      }}
    />
  );
}
