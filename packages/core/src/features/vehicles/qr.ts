import "server-only";
import QRCode from "qrcode";
import { garageAppUrl } from "../../env";

/** Absolute URL printed in the windscreen QR code. */
export function publicVehicleUrl(qrToken: string): string {
  return new URL(`/v/${qrToken}`, garageAppUrl()).toString();
}

/** QR code as an SVG string, generated on the server (no client JS, prints crisply at any size). */
export function qrSvg(text: string): Promise<string> {
  return QRCode.toString(text, { type: "svg", errorCorrectionLevel: "M", margin: 1, color: { dark: "#000000", light: "#ffffff" } });
}
