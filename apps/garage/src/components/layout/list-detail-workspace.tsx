"use client";

import { useCallback, useSyncExternalStore } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";

const DESKTOP = "(min-width: 1280px)";

function useIsDesktop() {
  const subscribe = useCallback((notify: () => void) => {
    const m = window.matchMedia(DESKTOP);
    m.addEventListener("change", notify);
    return () => m.removeEventListener("change", notify);
  }, []);
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(DESKTOP).matches,
    () => true,
  );
}

/**
 * List on the left, the selected record on the right from 1280px; below that the record opens
 * in a sheet over the list. The panel is server-rendered from `?{param}=`; closing drops that
 * param and keeps the list filters. Used by Check-In (`job`) and RWR (`case`).
 */
export function ListDetailWorkspace({
  children,
  panel,
  panelTitle,
  param,
  label,
}: {
  children: React.ReactNode;
  panel: React.ReactNode | null;
  panelTitle: string | null;
  /** Query param that holds the selected record's id. */
  param: string;
  /** Accessible name for the panel when there is no title, e.g. "Selected job". */
  label: string;
}) {
  const desktop = useIsDesktop();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const close = () => {
    const next = new URLSearchParams(params);
    next.delete(param);
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  if (!panel) return <>{children}</>;
  if (!desktop) {
    return (
      <>
        {children}
        <Sheet open onOpenChange={(open) => !open && close()}>
          <SheetContent className="w-full overflow-y-auto [--sheet-width:480px]">
            <SheetTitle className="sr-only">{panelTitle ?? label}</SheetTitle>
            <div className="px-4 pt-12 pb-6">{panel}</div>
          </SheetContent>
        </Sheet>
      </>
    );
  }
  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_400px]">
      <div className="min-w-0">{children}</div>
      <aside aria-label={panelTitle ?? label} className="relative rounded-card hairline border-ui-border-base bg-ui-bg-base p-4 xl:sticky xl:top-4">
        <Button variant="transparent" size="icon-small" aria-label="Close" className="absolute top-3 right-3" onClick={close}>
          <X />
        </Button>
        {panel}
      </aside>
    </div>
  );
}
