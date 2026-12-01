"use client";

import { ScanCodeButton } from "@/components/forms/scan-code-button";

const PART_FORMATS = ["code_128", "code_39", "code_93", "ean_13", "ean_8", "upc_a", "upc_e", "itf", "codabar", "qr_code", "data_matrix", "pdf417"];
const PART_NO = /^[A-Za-z0-9][A-Za-z0-9\-_/.]*$/;

/**
 * The part number in a scanned code: "P/N: 16510-61M00", "PART NO 16510-61M00", or a bare code
 * on a box or OEM label. Null (keep scanning) for anything that isn't a valid part number, such as a
 * web link or a sentence, so a stray code doesn't fill the field.
 */
export function pickPartNumber(raw: string): string | null {
  const text = raw.trim();
  const labelled = text.match(/(?:\bP\s*\/?\s*N|\bPART\s*(?:NO\.?|NUMBER|#)?|\bOEM(?:\s*NO\.?)?)\s*[:#=]?\s*([A-Za-z0-9][A-Za-z0-9\-_/.]+)/i)?.[1];
  // A bare code has no spaces; a line with spaces is a sentence, not a part number.
  const first = text.split(/\r?\n/)[0]!.trim();
  const value = labelled ?? first;
  if (value.length < 2 || value.length > 60 || !PART_NO.test(value)) return null;
  return value.toUpperCase();
}

/** Part No. field's scan button: the barcode or QR on the part's box or OEM label. */
export function ScanPartNumberButton({ onScan }: { onScan: (partNumber: string) => void }) {
  return (
    <ScanCodeButton
      label="Scan part number barcode or QR"
      title="Scan Part Number"
      description="Point the camera at the barcode or QR code on the part's box or OEM label."
      fallback="the part number"
      formats={PART_FORMATS}
      pick={pickPartNumber}
      onScan={onScan}
    />
  );
}
