import "server-only";
import { randomUUID } from "node:crypto";
import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { bearer, phoneNumber } from "better-auth/plugins";
import { eq } from "drizzle-orm";
import { customerAccount, customerAuthAccount, customerSession, customerVerification } from "@bms-carvolf/database/schema";
import { surfaceAuthUrl } from "../../env";
import { lazyObject } from "../../lib/lazy";
import { SESSION_TOKEN_HEADER, withoutCookies } from "../auth/bearer";
import { db } from "../db";
import { ipAddressHeaders } from "../rate-limit";
import { checkCode, customerKey } from "./codes";

/*
 * The customer sign-in: a second Better Auth instance with its own secret and its own tables, so a
 * customer token can't resolve to a staff user or the reverse (docs/architecture/customer-api-v1.md §2).
 *
 * The instance stays inside this file and its HTTP handler is mounted nowhere. That is what closes the
 * plugin's other endpoints (password sign-in, password reset, change number): only the functions below
 * reach it. The plugin's own send-code endpoint must stay unused, because it stores the code in clear
 * text; codes.ts issues them.
 */

/** How long a customer stays signed in without opening the app. Each day of use starts it again. */
export const CUSTOMER_SESSION_DAYS = 30;

const auth = lazyObject(() =>
  betterAuth({
    baseURL: surfaceAuthUrl("garage"),
    secret: customerKey("auth"),
    database: drizzleAdapter(db, { provider: "pg", schema: { user: customerAccount, session: customerSession, account: customerAuthAccount, verification: customerVerification } }),
    emailAndPassword: { enabled: false },
    session: { expiresIn: CUSTOMER_SESSION_DAYS * 86_400, updateAge: 86_400, cookieCache: { enabled: false } },
    advanced: { cookiePrefix: "cv-customer", ipAddress: { ipAddressHeaders: ipAddressHeaders() } },
    // Its messages can carry query values. Failures reach the log through customer-handler.ts, cleaned.
    logger: { disabled: true },
    plugins: [
      phoneNumber({
        sendOTP: () => {
          throw new Error("Codes are issued by server/customer/codes.ts.");
        },
        verifyOTP: ({ phoneNumber: phone, code }) => checkCode(phone, code),
        signUpOnVerification: {
          // Better Auth needs an address. Nothing is ever sent to it, and it says nothing about the person.
          getTempEmail: () => `${randomUUID()}@customer.carvolf.invalid`,
          // The plugin would use the number itself. Empty means "hasn't given a name yet".
          getTempName: () => "",
        },
      }),
      bearer({ requireSignature: true }),
    ],
  }),
);

/** A signed-in car owner. `name` is empty until they give one. */
export type Customer = { id: string; name: string; phone: string };

const asCustomer = (u: { id: string; name: string; phoneNumber?: string | null }): Customer => {
  if (!u.phoneNumber) throw new Error("Customer account without a mobile number.");
  return { id: u.id, name: u.name, phone: u.phoneNumber };
};

/** Signs in with a one-time code, creating the account the first time. Null when the code is wrong, used or expired. */
export async function signInWithCode(phone: string, code: string, headers: Headers): Promise<{ token: string; expiresAt: Date; customer: Customer } | null> {
  let result;
  try {
    result = await auth.api.verifyPhoneNumber({ body: { phoneNumber: phone, code }, headers: withoutCookies(headers), returnHeaders: true });
  } catch (err) {
    if (err instanceof APIError && err.body?.code === "INVALID_OTP") return null;
    throw err;
  }
  // The signed token from the bearer plugin; the unsigned one in the body isn't accepted (requireSignature).
  const token = result.headers.get(SESSION_TOKEN_HEADER);
  if (!token || !result.response.token) throw new Error("Customer sign-in made no session token.");
  const [row] = await db.select({ expiresAt: customerSession.expiresAt }).from(customerSession).where(eq(customerSession.token, result.response.token));
  return { token, expiresAt: row!.expiresAt, customer: asCustomer(result.response.user) };
}

/** The customer behind this request's bearer token, or null. Cookies are never read. */
export async function customerFrom(headers: Headers): Promise<Customer | null> {
  const session = await auth.api.getSession({ headers: withoutCookies(headers) });
  return session ? asCustomer(session.user) : null;
}

export async function signOutCustomer(headers: Headers): Promise<void> {
  await auth.api.signOut({ headers: withoutCookies(headers) });
}
