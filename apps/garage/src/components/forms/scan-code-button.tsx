"use client";

import { useEffect, useRef, useState } from "react";
import { ScanBarcode } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Presence } from "@/components/ui/presence";

/*
 * A field's scan button: opens the back camera and reads a barcode or QR code with the browser's
 * BarcodeDetector (Chrome on Android, and Chrome on desktop with a camera). No library and no
 * upload: frames never leave the device. Where the browser can't read codes, the dialog says so
 * and people type the value instead.
 */

type Detector = { detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]> };
type DetectorCtor = new (opts: { formats: string[] }) => Detector;

export type ScanCodeButtonProps = {
  /** Screen-reader name, e.g. "Scan VIN barcode". */
  label: string;
  title: string;
  description: string;
  /** What to type instead when scanning isn't possible: "the VIN", "the part number". */
  fallback: string;
  formats: string[];
  /** The value to keep from a code, or null to keep looking (e.g. not a 17-character VIN). */
  pick: (raw: string) => string | null;
  onScan: (value: string) => void;
};

export function ScanCodeButton({ label, onScan, ...dialog }: ScanCodeButtonProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant="ghost" size="icon-sm" aria-label={label} title={label} onClick={() => setOpen(true)}>
        <ScanBarcode />
      </Button>
      <Presence open={open}>
        {(o) => (
          <ScanDialog
            {...dialog}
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

function ScanDialog({
  open,
  onOpenChange,
  onScan,
  title,
  description,
  fallback,
  formats,
  pick,
}: Omit<ScanCodeButtonProps, "label"> & { open: boolean; onOpenChange: (o: boolean) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [cameraProblem, setCameraProblem] = useState<string | null>(null);
  const Ctor = typeof window === "undefined" ? undefined : (window as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;
  const supported = Boolean(Ctor && typeof navigator !== "undefined" && navigator.mediaDevices?.getUserMedia);
  const problem = supported ? cameraProblem : `This browser can't read barcodes. Use Chrome on an Android phone, or type ${fallback}.`;
  const formatKey = formats.join(",");

  useEffect(() => {
    if (!open || !Ctor || !supported) return;
    let stream: MediaStream | null = null;
    let stopped = false;
    const detector = new Ctor({ formats: formatKey.split(",") });
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (!video.current || stopped) return;
        video.current.srcObject = stream;
        await video.current.play();
        while (!stopped) {
          const codes = await detector.detect(video.current).catch(() => []);
          const hit = codes.map((c) => pick(c.rawValue)).find((v): v is string => Boolean(v));
          if (hit) {
            onScan(hit);
            return;
          }
          await new Promise((r) => setTimeout(r, 250));
        }
      } catch {
        setCameraProblem(`Couldn't open the camera. Allow camera access, or type ${fallback}.`);
      }
    })();
    return () => {
      stopped = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [open, onScan, pick, Ctor, supported, formatKey, fallback]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {problem ? (
          <p role="alert" className="text-sm text-muted-foreground">
            {problem}
          </p>
        ) : (
          <video ref={video} muted playsInline className="aspect-video w-full rounded-md bg-muted object-cover" />
        )}
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Close</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
