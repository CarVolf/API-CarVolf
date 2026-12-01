"use client";

import { ScanCodeButton } from "@/components/forms/scan-code-button";

const VIN = /[A-HJ-NPR-Z0-9]{17}/;
const VIN_FORMATS = ["code_39", "code_128", "qr_code", "data_matrix", "pdf417"];
const pickVin = (raw: string) => raw.toUpperCase().replace(/\s/g, "").match(VIN)?.[0] ?? null;

/** The VIN field's scan button: reads the barcode on the windscreen sticker or RC with the camera. */
export function ScanVinButton({ onScan }: { onScan: (vin: string) => void }) {
  return (
    <ScanCodeButton
      label="Scan VIN barcode"
      title="Scan VIN"
      description="Point the camera at the VIN barcode on the windscreen sticker, door pillar or RC."
      fallback="the VIN"
      formats={VIN_FORMATS}
      pick={pickVin}
      onScan={onScan}
    />
  );
}
