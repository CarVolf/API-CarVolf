import "server-only";
import { createRemoteJWKSet, errors, jwtVerify } from "jose";
import { customerVerification } from "@bms-carvolf/database/schema";
import { customerName, customerEmail } from "../../features/customer-app/schemas";
import type { Tx } from "../db/types";
import { keyed } from "./codes";

/*
 * Google ID tokens for the customer sign-in (docs/architecture/customer-api-v1.md §2). Checked here
 * against Google's published keys, never by asking the app. Better Auth's own check isn't used: it can't
 * tell a bad token from an unreachable Google, and doesn't look at email_verified.
 */

/** Google's keys. jose keeps them for ten minutes, and fetches again for a key it hasn't seen, at most every 30 seconds. */
const googleKeys = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));
const ISSUERS = ["https://accounts.google.com", "accounts.google.com"];
/** Seconds by which Google's clock and this server's may differ. */
const CLOCK_TOLERANCE = 10;

/** `name` is empty when Google sends none, or one a customer couldn't have typed. */
export type GoogleIdentity = { sub: string; email: string; name: string };
/** `reason` is for the log: a kind of failure, never anything from the token. */
export type GoogleCheck = { ok: true; identity: GoogleIdentity; expiresAt: Date } | { ok: false; unreachable: boolean; reason: string };

/** Errors that say the token is wrong. Any other means the keys couldn't be read. */
const isTokenFault = (code: string) => /^ERR_JW[TS]_/.test(code) || ["ERR_JOSE_ALG_NOT_ALLOWED", "ERR_JOSE_NOT_SUPPORTED", "ERR_JWKS_NO_MATCHING_KEY"].includes(code);

export async function checkGoogleToken(idToken: string, clientId: string): Promise<GoogleCheck> {
  const refused = (reason: string): GoogleCheck => ({ ok: false, unreachable: false, reason });
  let claims;
  try {
    // jose checks exp only when it is there, so it is required.
    ({ payload: claims } = await jwtVerify(idToken, googleKeys, { algorithms: ["RS256"], issuer: ISSUERS, audience: clientId, clockTolerance: CLOCK_TOLERANCE, requiredClaims: ["exp", "sub"] }));
  } catch (err) {
    const code = err instanceof errors.JOSEError ? err.code : err instanceof Error ? err.name : "unknown";
    const claim = err instanceof errors.JWTClaimValidationFailed || err instanceof errors.JWTExpired ? `:${err.claim}` : "";
    return isTokenFault(code) ? refused(`${code}${claim}`) : { ok: false, unreachable: true, reason: code };
  }
  if (claims.email_verified !== true) return refused("email_not_verified");
  const email = customerEmail.safeParse(claims.email);
  if (!email.success || !claims.sub) return refused("email_or_sub");
  const name = customerName.safeParse(claims.name);
  return { ok: true, identity: { sub: claims.sub, email: email.data, name: name.success ? name.data : "" }, expiresAt: new Date(claims.exp! * 1000) };
}

/**
 * Uses the token up; false if it was used before. In the sign-in's transaction: of two requests with one
 * token the second waits here for the first, and a sign-in that fails leaves the token usable.
 *
 * Only the signed part counts. The signature's last character can be changed without changing its bytes,
 * so the whole text would let one token in several times.
 */
export async function useGoogleToken(tx: Tx, idToken: string, expiresAt: Date): Promise<boolean> {
  const hash = keyed("google-token", idToken.slice(0, idToken.lastIndexOf(".")));
  const [used] = await tx
    .insert(customerVerification)
    // Kept until well after the token stops working by any server's clock.
    .values({ id: `google-token:${hash}`, identifier: hash, value: "used", expiresAt: new Date(expiresAt.getTime() + 10 * 60_000) })
    .onConflictDoNothing()
    .returning({ id: customerVerification.id });
  return Boolean(used);
}
