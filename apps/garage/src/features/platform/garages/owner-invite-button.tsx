"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { KeyRound } from "lucide-react";
import { Button } from "@bms-carvolf/ui/button";
import { resendOwnerInvite, type InviteLink } from "@bms-carvolf/core/features/platform/garages/actions";
import { InviteLinksDialog } from "./garage-dialogs";

/** Issues a fresh one-time set-password link for the owner; the old unused link stops working. */
export function OwnerInviteButton({ garageId }: { garageId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [link, setLink] = useState<InviteLink | null>(null);
  return (
    <>
      <Button
        variant="outline"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const r = await resendOwnerInvite(garageId);
            if (!r.ok) {
              toast.error(r.message);
              return;
            }
            setLink(r.data);
            router.refresh();
          })
        }
      >
        <KeyRound />
        New Owner Link
      </Button>
      <InviteLinksDialog
        title="Owner Login Link"
        description="Any earlier unused link for this person stops working. This one works once and expires in 72 hours."
        invites={link ? [link] : null}
        onClose={() => setLink(null)}
      />
    </>
  );
}
