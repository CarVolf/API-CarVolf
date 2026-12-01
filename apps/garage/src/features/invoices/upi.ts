import "server-only";
import { qrSvg } from "@/features/vehicles/qr";
import { upiPayUrl } from "./schemas";

/**
 * "Scan to Pay" for an issued invoice with money due, when the branch has a UPI ID.
 * The QR carries the exact balance and the invoice number as the note.
 */
export async function upiQrFor(
  inv: { status: string; number: string | null; total: number; amountPaid: number },
  upiId: string | null,
  payeeName: string,
): Promise<{ svg: string; upiId: string; amount: number } | null> {
  const amount = inv.total - inv.amountPaid;
  if (!upiId || inv.status !== "issued" || !inv.number || amount <= 0) return null;
  return { svg: await qrSvg(upiPayUrl(upiId, payeeName, amount, inv.number)), upiId, amount };
}
