"use client";

import { useEffect, useRef, useState } from "react";
import { ScanBarcode } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Presence } from "@/components/ui/presence";

type Detector = { detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]> };
type DetectorCtor = new (opts: { formats: string[] }) => Detector;
const VIN = /[A-HJ-NPR-Z0-9]{17}/;

/** The VIN field's scan button: reads the barcode on the windscreen sticker or RC with the camera. */
export function ScanVinButton({ onScan }: { onScan: (vin: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant="transparent" size="icon-small" aria-label="Scan VIN barcode" onClick={() => setOpen(true)}>
        <ScanBarcode />
      </Button>
      <Presence open={open}>
        {(o) => (
          <ScanDialog
            open={o}
            onOpenChange={setOpen}
            onScan={(v) => {
              onScan(v);
              setOpen(false);
            }}
          />
        )}
      </Presence>
    </>
  );
}

function ScanDialog({ open, onOpenChange, onScan }: { open: boolean; onOpenChange: (o: boolean) => void; onScan: (vin: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [cameraProblem, setCameraProblem] = useState<string | null>(null);
  const Ctor = typeof window === "undefined" ? undefined : (window as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;
  const supported = Boolean(Ctor && typeof navigator !== "undefined" && navigator.mediaDevices?.getUserMedia);
  const problem = supported ? cameraProblem : "This browser can't read barcodes. Use Chrome on an Android phone, or type the VIN.";

  useEffect(() => {
    if (!open || !Ctor || !supported) return;
    let stream: MediaStream | null = null;
    let stopped = false;
    const detector = new Ctor({ formats: ["code_39", "code_128", "qr_code", "data_matrix", "pdf417"] });
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (!video.current || stopped) return;
        video.current.srcObject = stream;
        await video.current.play();
        while (!stopped) {
          const codes = await detector.detect(video.current).catch(() => []);
          const hit = codes.map((c) => c.rawValue.toUpperCase().replace(/\s/g, "").match(VIN)?.[0]).find(Boolean);
          if (hit) {
            onScan(hit);
            return;
          }
          await new Promise((r) => setTimeout(r, 250));
        }
      } catch {
        setCameraProblem("Couldn't open the camera. Allow camera access, or type the VIN.");
      }
    })();
    return () => {
      stopped = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [open, onScan, Ctor, supported]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Scan VIN</DialogTitle>
          <DialogDescription>Point the camera at the VIN barcode on the windscreen sticker, door pillar or RC.</DialogDescription>
        </DialogHeader>
        {problem ? (
          <p role="alert" className="txt-compact-small text-ui-fg-subtle">
            {problem}
          </p>
        ) : (
          <video ref={video} muted playsInline className="aspect-video w-full rounded-inner bg-ui-bg-component object-cover" />
        )}
        <DialogFooter>
          <DialogClose render={<Button variant="secondary" />}>Close</DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
