import "server-only";
import { createHash } from "node:crypto";
import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { deleteSessionCookie } from "better-auth/cookies";
import { nextCookies } from "better-auth/next-js";
import { and, eq, isNull } from "drizzle-orm";
import { env } from "@/env";
import { lazyObject } from "@/lib/lazy";
import { appSurface, signInRefusal } from "@bms-carvolf/authorization/surface";
import { sessionPolicy } from "@bms-carvolf/authorization/session-policy";
import { authSecret } from "@bms-carvolf/authorization/auth-secret";
import { db } from "@/server/db";
import * as schema from "@bms-carvolf/database/schema";
import { ipAddressHeaders, limit, RATE_LIMITS, tooManyMessage } from "@/server/rate-limit";
import { recordSecurityEventSafely } from "./security-events";

/** The request headers inside a Better Auth hook (for the audit trail's IP network and browser). */
const hookHeaders = (ctx: { headers?: HeadersInit; request?: Request }) => new Headers(ctx.headers ?? ctx.request?.headers);

/**
 * Identity only: users, sessions, passwords. Authorisation (garage roles, platform
 * areas, plan gating) lives in src/server/auth/session.ts.
 */
function createAuth() {
  const production = env.NODE_ENV === "production";
  // This app's own cookie name, signing key and session lifetime (G1, docs/security/rbac-permission-matrix.md).
  const policy = sessionPolicy(appSurface());
  return betterAuth({
    baseURL: env.BETTER_AUTH_URL,
    secret: authSecret(env.BETTER_AUTH_SECRET, policy.app),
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
      expiresIn: policy.expiresIn,
      updateAge: policy.updateAge,
      cookieCache: policy.cookieCacheMaxAge ? { enabled: true, maxAge: policy.cookieCacheMaxAge } : { enabled: false },
      // Which app made the session; session.ts accepts only this app's (packages/authorization/src/session-policy.ts).
      additionalFields: {
        app: { type: "string", required: false, input: false },
      },
    },
    databaseHooks: {
      session: {
        create: {
          before: async (session) => ({ data: { ...session, app: policy.app } }),
        },
      },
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
      // Separate from the other app's cookie even on one host (local development).
      cookiePrefix: policy.cookiePrefix,
      // Client IP for rate limits: only headers the platform overwrites (see src/server/rate-limit.ts).
      ipAddress: { ipAddressHeaders: ipAddressHeaders() },
      // Session cookies are HttpOnly and SameSite=Lax (Better Auth defaults), and Secure with the
      // __Secure- prefix whenever BETTER_AUTH_URL is https, which src/env.ts requires in production.
    },
    // The app's own origin (BETTER_AUTH_URL) is trusted automatically; nothing else is.
    trustedOrigins: [env.BETTER_AUTH_URL],
    /*
     * Public routes the app never calls. Profile, password and account changes go through the
     * app's own server actions (validated, rate-limited and audited); leaving these open would let
     * a signed-in user bypass that, e.g. set an unvalidated phone, change a password without the
     * activity log, or start a reset flow that has no email to deliver it. Server-side auth.api
     * calls are unaffected (disabledPaths applies to HTTP requests only).
     */
    disabledPaths: [
      "/update-user",
      "/change-email",
      "/change-password",
      "/delete-user",
      "/request-password-reset",
      "/forget-password",
      "/reset-password",
      "/send-verification-email",
      "/verify-email",
    ],
    hooks: {
      /*
       * Per-account sign-in limit (the rate limits above are per IP). The key is a hash of the
       * email, so the rate_limit table never holds addresses. Counts every attempt, so a person
       * who mistypes ten times in 15 minutes waits too; the message says how long.
       */
      before: createAuthMiddleware(async (ctx) => {
        // Sign-out is audited here, while the session still exists to say whose it was (G6).
        if (ctx.path === "/sign-out") {
          const current = await getSessionFromCtx(ctx).catch(() => null);
          if (current) await recordSecurityEventSafely({ event: "sign_out", userId: current.user.id, headers: hookHeaders(ctx) });
          return;
        }
        if (ctx.path !== "/sign-in/email") return;
        const email = typeof ctx.body?.email === "string" ? ctx.body.email.trim().toLowerCase() : "";
        if (!email) return;
        const key = createHash("sha256").update(email, "utf8").digest("hex").slice(0, 40);
        const result = await limit(`sign-in:account:${key}`, RATE_LIMITS.signInAccount);
        if (!result.allowed) {
          await recordSecurityEventSafely({ event: "sign_in_throttled", ...(await accountFor(email)), headers: hookHeaders(ctx) });
          throw new APIError("TOO_MANY_REQUESTS", { message: tooManyMessage(result.retryAfter, "sign-in attempts for this account") });
        }
      }),
      /*
       * Each app signs in only the people provisioned for it (signInRefusal, G3): active garage
       * staff on the garage app, active console admins on the console. Access to one never implies
       * the other. Checked after the password, so the refusal never tells a stranger which emails
       * have accounts. The new session is deleted and its cookies cleared; the guards in
       * session.ts enforce the same rule on every request.
       */
      after: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== "/sign-in/email") return;
        const created = ctx.context.newSession;
        if (!created) {
          // Wrong password or unknown address: Better Auth answers the same way to both, and so does the trail.
          if (ctx.context.returned instanceof APIError) {
            const email = typeof ctx.body?.email === "string" ? ctx.body.email : "";
            await recordSecurityEventSafely({ event: "sign_in_failed", ...(await accountFor(email)), headers: hookHeaders(ctx), detail: { status: ctx.context.returned.status } });
          }
          return;
        }
        const surface = appSurface();
        if (surface === "all") {
          await recordSecurityEventSafely({ event: "sign_in", userId: created.user.id, headers: hookHeaders(ctx) });
          return;
        }
        const userId = created.user.id;
        const [[admin], [member]] = await Promise.all([
          db.select({ status: schema.platformAdmin.status }).from(schema.platformAdmin).where(eq(schema.platformAdmin.userId, userId)),
          db
            .select({ id: schema.staff.id })
            .from(schema.staff)
            .innerJoin(schema.garage, eq(schema.staff.garageId, schema.garage.id))
            .where(and(eq(schema.staff.userId, userId), eq(schema.staff.status, "active"), isNull(schema.staff.deletedAt), isNull(schema.garage.deletedAt)))
            .limit(1),
        ]);
        const refusal = signInRefusal(surface, { consoleAdmin: admin?.status ?? null, garageStaff: Boolean(member) });
        if (!refusal) {
          await recordSecurityEventSafely({ event: "sign_in", userId, headers: hookHeaders(ctx) });
          return;
        }
        await recordSecurityEventSafely({ event: "sign_in_refused", userId, headers: hookHeaders(ctx), detail: { app: surface } });
        await ctx.context.internalAdapter.deleteSession(created.session.token);
        deleteSessionCookie(ctx);
        throw new APIError("FORBIDDEN", { message: refusal });
      }),
    },
    plugins: [nextCookies()], // must stay last
  });
}

/**
 * The account an email belongs to, for the audit trail: its user id when there is one, otherwise the
 * typed address (stored only as a keyed hash). Never returned to the person signing in.
 */
async function accountFor(email: string): Promise<{ userId: string | null; email: string }> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return { userId: null, email: "" };
  const [u] = await db.select({ id: schema.user.id }).from(schema.user).where(eq(schema.user.email, normalized)).limit(1);
  return { userId: u?.id ?? null, email: normalized };
}

/** Created on first use, not at import, so `next build` needs no auth secret (see src/lib/lazy.ts). */
export const auth: ReturnType<typeof createAuth> = lazyObject(createAuth);

export type Session = typeof auth.$Infer.Session;
