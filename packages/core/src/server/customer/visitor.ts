import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { customerWebKey } from "../../env";
import { clientIpFrom, limit, limitByIp, type LimitResult, type LimitRule } from "../rate-limit";

/*
 * Whose address a customer request counts against. The customer website calls from its own server, so
 * without help all its visitors would share one address. It sends the visitor's in CLIENT_IP_HEADER with
 * a shared key in WEB_KEY_HEADER. Without the right key the address is ignored: anyone could write one
 * and get a fresh limit each time. Used for the per-address limits here and for nothing else.
 */

export const CLIENT_IP_HEADER = "x-carvolf-client-ip";
export const WEB_KEY_HEADER = "x-carvolf-web-key";

const digest = (s: string) => createHash("sha256").update(s).digest();

/** The visitor's address the website vouches for, or null. */
export function visitorIp(headers: Pick<Headers, "get">): string | null {
  const key = customerWebKey();
  const sent = headers.get(WEB_KEY_HEADER);
  // Hashes have one length, so the comparison takes the same time whatever was sent.
  if (!key || !sent || !timingSafeEqual(digest(sent), digest(key))) return null;
  // "production": no fallback address. A malformed one counts as none.
  return clientIpFrom(headers, [CLIENT_IP_HEADER], "production");
}

/** limitByIp, by the visitor's address when the website vouches for one. */
export function limitByVisitor(name: string, rule: LimitRule, headers: Headers): Promise<LimitResult> {
  const ip = visitorIp(headers);
  return ip ? limit(`app:${name}:ip:${ip}`, rule) : limitByIp(name, rule);
}
