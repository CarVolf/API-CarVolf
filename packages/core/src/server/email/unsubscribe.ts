import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { garageAppUrl, linkSigningSecret } from "../../env";

/*
 * Unsubscribe links for CarVolf's offers to garages: /unsubscribe?g=<garage id>&s=<signature>.
 * The HMAC stops anyone unsubscribing other garages by guessing ids. The console makes these links
 * and the garage app checks them, so the key must be the same in both deployments
 * (linkSigningSecret: LINK_SIGNING_SECRET, else BETTER_AUTH_SECRET, so existing links keep working).
 */
const sign = (garageId: string) => createHmac("sha256", linkSigningSecret()).update(`unsubscribe:${garageId}`).digest("base64url").slice(0, 32);

export function unsubscribeUrl(garageId: string): string {
  const u = new URL("/unsubscribe", garageAppUrl());
  u.searchParams.set("g", garageId);
  u.searchParams.set("s", sign(garageId));
  return u.toString();
}

export function validUnsubscribe(garageId: string, signature: string): boolean {
  const want = Buffer.from(sign(garageId));
  const got = Buffer.from(String(signature));
  return want.length === got.length && timingSafeEqual(want, got);
}
