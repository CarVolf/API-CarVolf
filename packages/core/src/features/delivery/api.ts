import "server-only";
import { z } from "zod";
import { ApiError } from "../../server/api/handler";
import { DELIVERY_TABS, MAX_OTP_ATTEMPTS, type DeliveryTab } from "./schemas";
import type { GateLookup } from "./queries";

/*
 * The mobile API's view of delivery and the gate (GET /api/v1/deliveries, /api/v1/gate-passes/*).
 * The queries and actions are the web's own; this file only reads the request and picks the
 * fields the app shows. Scan tokens and OTPs travel only in request bodies, never in URLs, and
 * a lookup never returns the token or the OTP hash.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function passIdFromPath(value: string | string[] | undefined): string {
  const id = Array.isArray(value) ? value[0] : value;
  if (!id || !UUID.test(id)) throw new ApiError(404, "not_found", "Gate pass not found.");
  return id;
}

export function deliveryTab(url: URL): DeliveryTab {
  const tab = url.searchParams.get("tab");
  return tab && (DELIVERY_TABS as readonly string[]).includes(tab) ? (tab as DeliveryTab) : "gate_pass_issued";
}

/** Body of POST /gate-passes/lookup: the token from a scanned QR, or the number printed on the pass. */
export const lookupBody = z.union([
  z.object({ token: z.string().trim().min(1).max(200) }).strict(),
  z.object({ number: z.string().trim().min(1, "Enter the gate pass number.").max(30, "Check the gate pass number.") }).strict(),
]);

export const scanBody = z.object({ token: z.string().trim().min(1).max(200) });

export function gateLookupDto(p: GateLookup) {
  const otpLocked = p.otpAttempts >= MAX_OTP_ATTEMPTS;
  return {
    id: p.passId,
    number: p.number,
    state: p.state,
    jobId: p.jobId,
    jobNumber: p.jobNumber,
    vehicle: p.vehicle,
    registrationNo: p.registrationNo,
    colour: p.colour,
    customerName: p.customerName,
    receiverName: p.receiverName,
    receiverPhone: p.receiverPhone,
    relation: p.relation,
    idProofType: p.idProofType,
    idProofLast4: p.idProofLast4,
    issuedAt: p.issuedAt.toISOString(),
    verifiedAt: p.verifiedAt ? p.verifiedAt.toISOString() : null,
    otpExpiresAt: p.otpExpiresAt.toISOString(),
    otpAttemptsLeft: Math.max(MAX_OTP_ATTEMPTS - p.otpAttempts, 0),
    otpLocked,
  };
}
