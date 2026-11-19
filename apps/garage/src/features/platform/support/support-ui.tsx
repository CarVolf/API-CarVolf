"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { LifeBuoy, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { exitGarageSupport, openGarageAsSupport } from "./actions";

/** Console: open a garage in support mode (Super Admin only; the server checks too). */
export function OpenGarageButton({ garageId }: { garageId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant="secondary"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const r = await openGarageAsSupport(garageId);
          if (!r.ok) {
            toast.error(r.message);
            return;
          }
          toast.success(r.message);
          router.push(r.data.href);
          router.refresh();
        })
      }
    >
      <LifeBuoy />
      {pending ? "Opening…" : "Open Garage"}
    </Button>
  );
}

/** The strip across the garage app while a Super Admin works in it. */
export function SupportBanner({ garageName }: { garageName: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-2 hairline border-ui-tag-orange-border bg-ui-tag-orange-bg px-4 py-2 txt-compact-small text-ui-tag-orange-text md:rounded-surface"
    >
      <p className="flex items-center gap-2">
        <LifeBuoy aria-hidden className="size-4 shrink-0" />
        <span>
          <span className="txt-compact-small-plus">Support mode</span> · You&apos;re working in {garageName} as CarVolf, with Garage Admin rights. Every change is logged.
        </span>
      </p>
      <Button
        size="small"
        variant="secondary"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const r = await exitGarageSupport();
            router.push(r.ok ? r.data.href : "/admin/garages");
            router.refresh();
          })
        }
      >
        <LogOut />
        Exit Support Mode
      </Button>
    </div>
  );
}
