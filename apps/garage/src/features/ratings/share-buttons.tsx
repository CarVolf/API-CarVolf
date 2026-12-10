"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Copy, ExternalLink, Mail, MessageCircle, QrCode } from "lucide-react";
import { Button } from "@bms-carvolf/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@bms-carvolf/ui/dialog";
import { Input } from "@bms-carvolf/ui/input";
import { PresenceFor } from "@bms-carvolf/ui/presence-for";
import { NEW_TAB } from "@bms-carvolf/core/lib/new-tab";
import { emailRatingLink, getRatingShare, type RatingShare } from "@bms-carvolf/core/features/ratings/actions";

/**
 * Completed Jobs row: send the customer a thank-you with the rating link on WhatsApp or by email,
 * or show the rating QR to scan at the counter. Clicks don't open the row.
 */
export function RatingShareButtons({ jobId }: { jobId: string }) {
  const [pending, start] = useTransition();
  const [qr, setQr] = useState<RatingShare | null>(null);

  function whatsapp() {
    // Open the tab now (inside the click) so popup blockers allow it; point it at WhatsApp once ready.
    const tab = window.open("about:blank", "_blank");
    start(async () => {
      const r = await getRatingShare(jobId);
      if (!r.ok || !r.data.whatsappUrl) {
        tab?.close();
        toast.error(r.ok ? "The customer has no valid mobile number for WhatsApp." : r.message);
        return;
      }
      if (tab) tab.location.href = r.data.whatsappUrl;
      else window.location.href = r.data.whatsappUrl;
    });
  }

  function email() {
    start(async () => {
      const r = await emailRatingLink(jobId);
      if (!r.ok) toast.error(r.message);
      else toast.success(r.message);
    });
  }

  function showQr() {
    start(async () => {
      const r = await getRatingShare(jobId);
      if (!r.ok) {
        toast.error(r.message);
        return;
      }
      setQr(r.data);
    });
  }

  return (
    <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
      <Button size="icon-sm" variant="ghost" aria-label="Send thank-you and rating link on WhatsApp" title="Send on WhatsApp" disabled={pending} onClick={whatsapp}>
        <MessageCircle />
      </Button>
      <Button size="icon-sm" variant="ghost" aria-label="Email the thank-you and rating link" title="Send by Email" disabled={pending} onClick={email}>
        <Mail />
      </Button>
      <Button size="icon-sm" variant="ghost" aria-label="Show rating QR" title="Rating QR" disabled={pending} onClick={showQr}>
        <QrCode />
      </Button>
      <PresenceFor value={qr}>{(share, o) => <RatingQrDialog share={share} open={o} onClose={() => setQr(null)} />}</PresenceFor>
    </div>
  );
}

function RatingQrDialog({ share, open, onClose }: { share: RatingShare; open: boolean; onClose: () => void }) {
  async function copy() {
    try {
      await navigator.clipboard.writeText(share.url);
      toast.success("Link copied.");
    } catch {
      toast.error("Couldn't copy. Select the link and copy it manually.");
    }
  }
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Rate {share.jobNumber}</DialogTitle>
          <DialogDescription>
            {share.submitted
              ? `${share.customer} has already rated this visit.`
              : `${share.customer} scans this to rate the service and the garage. No login; they confirm the last 4 digits of their mobile.`}
          </DialogDescription>
        </DialogHeader>
        {/* Server-generated SVG from the qrcode library; encodes only the rating link. */}
        <div className="mx-auto size-56 rounded-lg border border-border bg-white p-2 [&>svg]:size-full" role="img" aria-label={`QR code for ${share.url}`} dangerouslySetInnerHTML={{ __html: share.qrSvg }} />
        <Input readOnly value={share.url} aria-label="Rating link" className="font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
        <DialogFooter>
          <Button variant="outline" onClick={copy}>
            <Copy />
            Copy Link
          </Button>
          <Button asChild>
            <a href={share.url} {...NEW_TAB}>
              <ExternalLink />
              Open Link
            </a>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
