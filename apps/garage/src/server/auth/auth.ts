import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { env } from "@/env";
import { lazyObject } from "@/lib/lazy";
import { db } from "@/server/db";
import * as schema from "@/server/db/schema";
import { ipAddressHeaders } from "@/server/rate-limit";

/**
 * Identity only: users, sessions, passwords. Authorisation (garage roles, platform
 * areas, plan gating) lives in src/server/auth/session.ts.
 */
function createAuth() {
  const production = env.NODE_ENV === "production";
  return betterAuth({
    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET,
    database: drizzleAdapter(db, { provider: "pg", schema }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      // Self sign-up is off: staff join by invite, garages are created by CarVolf.
      // Outside production the sign-up endpoint stays open for local tooling only; no page links to it.
      disableSignUp: production,
      // Turn on once an email provider is wired up (plan phase 1 follow-up / R2).
      requireEmailVerification: false,
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7, // 7 days
      updateAge: 60 * 60 * 24, // refresh daily
      cookieCache: { enabled: true, maxAge: 5 * 60 },
    },
    user: {
      additionalFields: {
        phone: { type: "string", required: false },
      },
    },
    /*
     * Stored in the rate_limit table so limits hold across serverless instances and restarts.
     * Keys are "<client ip>|<path>". Paths not listed get 100 requests a minute per IP.
     */
    rateLimit: {
      enabled: true,
      storage: "database",
      modelName: "rateLimit",
      window: 60,
      max: 100,
      customRules: {
        "/sign-in/email": { window: 60, max: 5 },
        "/sign-up/email": { window: 60, max: 3 },
        "/change-password": { window: 60, max: 5 },
        "/change-email": { window: 60, max: 3 },
        "/request-password-reset": { window: 15 * 60, max: 3 },
        "/forget-password": { window: 15 * 60, max: 3 },
        "/reset-password": { window: 15 * 60, max: 5 },
        "/send-verification-email": { window: 15 * 60, max: 3 },
        // Called by the client SDK (useSession); keep it generous.
        "/get-session": { window: 60, max: 300 },
      },
    },
    advanced: {
      // Client IP for rate limits: only headers the platform overwrites (see src/server/rate-limit.ts).
      ipAddress: { ipAddressHeaders: ipAddressHeaders() },
      // Session cookies are HttpOnly and SameSite=Lax (Better Auth defaults), and Secure with the
      // __Secure- prefix whenever BETTER_AUTH_URL is https, which src/env.ts requires in production.
    },
    // The app's own origin (BETTER_AUTH_URL) is trusted automatically; nothing else is.
    trustedOrigins: [env.BETTER_AUTH_URL],
    plugins: [nextCookies()], // must stay last
  });
}

/** Created on first use, not at import, so `next build` needs no auth secret (see src/lib/lazy.ts). */
export const auth: ReturnType<typeof createAuth> = lazyObject(createAuth);

export type Session = typeof auth.$Infer.Session;
