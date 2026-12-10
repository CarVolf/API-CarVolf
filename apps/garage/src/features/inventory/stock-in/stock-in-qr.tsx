"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Copy, ExternalLink, Smartphone } from "lucide-react";
import { Button } from "@bms-carvolf/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@bms-carvolf/ui/dialog";
import { Input } from "@bms-carvolf/ui/input";
import { Presence } from "@bms-carvolf/ui/presence";
import { NEW_TAB } from "@bms-carvolf/core/lib/new-tab";

/** Part In → Use Phone: a QR that opens Stock In on a phone, to receive parts there and scan them. */
export function StockInQrButton({ url, qrSvg, branchName }: { url: string; qrSvg: string; branchName: string }) {
  const [open, setOpen] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link copied.");
    } catch {
      toast.error("Couldn't copy. Select the link and copy it manually.");
    }
  }

  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <Smartphone />
        Use Phone
      </Button>
      <Presence open={open}>
        {(o) => (
          <Dialog open={o} onOpenChange={setOpen}>
            <DialogContent className="sm:max-w-sm">
              <DialogHeader>
                <DialogTitle>Stock In on a Phone</DialogTitle>
                <DialogDescription>
                  Scan with the phone to receive purchase orders or record parts at {branchName}, typing quantities or scanning each part. Staff sign in with their own account.
                </DialogDescription>
              </DialogHeader>
              {/* Server-generated SVG from the qrcode library; encodes only the Stock In page URL. */}
              <div className="mx-auto size-56 rounded-lg border border-border bg-white p-2 [&>svg]:size-full" role="img" aria-label={`QR code for ${url}`} dangerouslySetInnerHTML={{ __html: qrSvg }} />
              <Input readOnly value={url} aria-label="Stock In link" className="font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
              <DialogFooter>
                <Button variant="outline" onClick={copy}>
                  <Copy />
                  Copy Link
                </Button>
                <Button asChild>
                  <a href={url} {...NEW_TAB}>
                    <ExternalLink />
                    Open Link
                  </a>
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
      </Presence>
    </>
  );
}
