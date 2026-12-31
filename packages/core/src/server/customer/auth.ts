import "server-only";
import type { BetterAuthPlugin } from "better-auth";
import { betterAuth } from "better-auth";
import { createAuthEndpoint } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { setSessionCookie } from "better-auth/cookies";
import { bearer } from "better-auth/plugins";
import { z } from "zod";
import { customerAccount, customerAuthAccount, customerSession, customerVerification } from "@bms-carvolf/database/schema";
import { surfaceAuthUrl } from "../../env";
import { lazyObject } from "../../lib/lazy";
import { SESSION_TOKEN_HEADER, withoutCookies } from "../auth/bearer";
import { db } from "../db";
import { ipAddressHeaders } from "../rate-limit";
import { customerKey } from "./codes";

/*
 * The customer sessions: a second Better Auth instance with its own secret and its own tables, so a
 * customer token can't resolve to a staff user or the reverse (docs/architecture/customer-api-v1.md §2).
 *
 * The instance stays inside this file and its HTTP handler is mounted nowhere: only the functions below
 * reach it. It has no sign-in method of its own. CarVolf checks the emailed code (codes.ts) or the Google
 * token (google.ts), finds the account (identity.ts), and only then starts a session here. Better Auth's
 * own code plugins stay unused, because they store codes in clear text.
 */

/** How long a customer stays signed in without opening the app. Each day of use starts it again. */
export const CUSTOMER_SESSION_DAYS = 30;

/** Starts a session for an account that has already been proven. It has no path, so it can't be served over HTTP. */
const provenSessions = {
  id: "carvolf-proven-session",
  endpoints: {
    startProvenSession: createAuthEndpoint({ method: "POST", body: z.object({ accountId: z.string() }), metadata: { SERVER_ONLY: true } }, async (ctx) => {
      const user = await ctx.context.internalAdapter.findUserById(ctx.body.accountId);
      const session = user && (await ctx.context.internalAdapter.createSession(user.id));
      if (!session) throw new Error("Customer sign-in made no session.");
      // The bearer plugin turns this into the signed token; the cookie itself never leaves the server.
      await setSessionCookie(ctx, { session, user });
      return { expiresAt: session.expiresAt };
    }),
  },
} satisfies BetterAuthPlugin;

const auth = lazyObject(() =>
  betterAuth({
    baseURL: surfaceAuthUrl("garage"),
    secret: customerKey("auth"),
    database: drizzleAdapter(db, { provider: "pg", schema: { user: customerAccount, session: customerSession, account: customerAuthAccount, verification: customerVerification } }),
    emailAndPassword: { enabled: false },
    user: {
      additionalFields: {
        phoneNumber: { type: "string", required: false, input: false },
        consentAt: { type: "date", required: false, input: false },
      },
    },
    session: { expiresIn: CUSTOMER_SESSION_DAYS * 86_400, updateAge: 86_400, cookieCache: { enabled: false } },
    advanced: { cookiePrefix: "cv-customer", ipAddress: { ipAddressHeaders: ipAddressHeaders() } },
    // Its messages can carry query values. Failures reach the log through customer-handler.ts, cleaned.
    logger: { disabled: true },
    plugins: [provenSessions, bearer({ requireSignature: true })],
  }),
);

/**
 * A signed-in car owner. The email is proven and says who they are. `phone` (E.164) is only what they typed:
 * nobody checked it, others may have typed the same, and it must never find an account or a record.
 */
export type Customer = { id: string; email: string; /** Empty until given. */ name: string; phone: string | null; consented: boolean };
/** One who has given everything registration needs. */
export type RegisteredCustomer = Customer & { phone: string; consented: true };

export const isRegistered = (c: Customer): c is RegisteredCustomer => Boolean(c.name && c.phone && c.consented);

/** Starts a session. The caller has proven that this account's owner is asking. */
export async function startSession(accountId: string, headers: Headers): Promise<{ token: string; expiresAt: Date; customer: Customer }> {
  const result = await auth.api.startProvenSession({ body: { accountId }, headers: withoutCookies(headers), returnHeaders: true });
  // The signed token from the bearer plugin; an unsigned one isn't accepted (requireSignature).
  const token = result.headers.get(SESSION_TOKEN_HEADER);
  const signedIn = new Headers(withoutCookies(headers));
  signedIn.set("authorization", `Bearer ${token}`);
  const customer = token ? await customerFrom(signedIn) : null;
  if (!token || !customer) throw new Error("Customer sign-in made no session token.");
  return { token, expiresAt: result.response.expiresAt, customer };
}

/** The customer behind this request's bearer token, or null. Cookies are never read. */
export async function customerFrom(headers: Headers): Promise<Customer | null> {
  const session = await auth.api.getSession({ headers: withoutCookies(headers) });
  if (!session) return null;
  const { id, email, name, phoneNumber, consentAt } = session.user;
  return { id, email, name, phone: phoneNumber ?? null, consented: Boolean(consentAt) };
}

export async function signOutCustomer(headers: Headers): Promise<void> {
  await auth.api.signOut({ headers: withoutCookies(headers) });
}
