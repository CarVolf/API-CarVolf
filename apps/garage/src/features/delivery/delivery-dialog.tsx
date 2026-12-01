"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { StatusBadge } from "@/components/carvolf/status-badge";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { DeliveryWorkspace, type DeliveryWorkspaceData } from "./delivery-workspace";

/** Opened by ?open=<job id> on the Vehicle Delivery list; closing drops the parameter. */
export function DeliveryDialog({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [open, setOpen] = useState(true);
  const close = () => {
    const next = new URLSearchParams(searchParams.toString());
    next.delete("open");
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (o) return;
        setOpen(false);
        setTimeout(close, 150); // let the close animation finish
      }}
    >
      <DialogContent className="max-h-[calc(100dvh-2rem)] gap-0 overflow-y-auto p-0 sm:max-w-5xl">{children}</DialogContent>
    </Dialog>
  );
}

export function DeliveryDialogBody({ data }: { data: DeliveryWorkspaceData }) {
  return (
    <>
      <DeliveryHeader data={data} />
      <DeliveryWorkspace data={data} />
    </>
  );
}

export function DeliveryHeader({ data, asDialog = true }: { data: DeliveryWorkspaceData; asDialog?: boolean }) {
  const Title = asDialog ? DialogTitle : "h2";
  return (
    <div className="flex flex-wrap items-center gap-3 border-b border-border py-4 pr-14 pl-6">
      <Title className="font-mono text-lg font-medium">{data.job.jobNumber}</Title>
      <StatusBadge tone={data.status.color}>{data.status.label}</StatusBadge>
      {asDialog && (
        <DialogDescription className="sr-only">
          Delivery of {data.job.vehicle.registrationNo} for {data.job.customer.name}
        </DialogDescription>
      )}
    </div>
  );
}

export function DeliveryDialogLoading() {
  return (
    <>
      <div className="border-b border-border py-4 pr-14 pl-6">
        <DialogTitle className="text-lg font-medium text-muted-foreground">Loading delivery…</DialogTitle>
        <DialogDescription className="sr-only">The delivery details are loading.</DialogDescription>
      </div>
      <div className="grid min-h-96 md:grid-cols-2" aria-hidden>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex flex-col gap-3 border-b border-border p-6 md:odd:border-r">
            <div className="h-4 w-32 motion-safe:animate-pulse rounded bg-muted" />
            <div className="h-4 w-48 motion-safe:animate-pulse rounded bg-muted" />
            <div className="h-4 w-40 motion-safe:animate-pulse rounded bg-muted" />
          </div>
        ))}
      </div>
    </>
  );
}

export function DeliveryDialogMissing() {
  return (
    <div className="flex flex-col gap-2 p-6 pr-14">
      <DialogTitle className="text-base font-medium">Delivery not found</DialogTitle>
      <DialogDescription>This job isn&apos;t at your branch, or the link is out of date.</DialogDescription>
    </div>
  );
}
