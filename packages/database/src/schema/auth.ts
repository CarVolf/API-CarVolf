import { pgTable, text, timestamp, boolean, index, integer, bigint, date } from "drizzle-orm/pg-core";

/**
 * Tables required by Better Auth (core). Identity only: garage roles live in
 * staff/role (tenancy.ts) and platform roles in platform_admin (platform.ts).
 * Field names must stay in sync with Better Auth; see
 * https://www.better-auth.com/docs/concepts/database before renaming.
 */
export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  phone: text("phone"),
  /** A second email, different from the sign-in email, for account recovery. Set on My Profile or by a Super Admin for console admins. */
  recoveryEmail: text("recovery_email"),
  /** Set when CarVolf gives a temporary password; every guard sends the person to /change-password until they pick their own. */
  mustChangePassword: boolean("must_change_password").notNull().default(false),
  /** Set by Better Auth's two-factor plugin once a code has been confirmed (console only; G11). */
  twoFactorEnabled: boolean("two_factor_enabled").notNull().default(false),
  /** Personal details on My Profile (and Admin Users for console admins). `image` is the profile photo. */
  dateOfBirth: date("date_of_birth", { mode: "string" }),
  gender: text("gender"),
  department: text("department"),
  bio: text("bio"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /**
     * The app that created the session: garage, console, or local (development). Each app accepts
     * only its own sessions and revokes only its own (packages/authorization/src/session-policy.ts).
     * Null on sessions from before the split; those are refused.
     */
    app: text("app"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [index("session_user_id_idx").on(t.userId), index("session_user_app_idx").on(t.userId, t.app)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [index("account_user_id_idx").on(t.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [index("verification_identifier_idx").on(t.identifier)],
);

/**
 * Fixed-window rate limits, shared across server instances. Better Auth uses it for sign-in
 * and other auth endpoints (model "rateLimit"); src/server/rate-limit.ts uses it for app
 * actions with keys prefixed "app:". last_request is epoch milliseconds.
 */
/**
 * Better Auth's two-factor plugin (TOTP + backup codes), used by VolfConsole (G11,
 * docs/security/rbac-permission-matrix.md). The secret and backup codes are encrypted by Better Auth
 * with the console's own key; the garage app never reads them.
 */
export const twoFactor = pgTable(
  "two_factor",
  {
    id: text("id").primaryKey(),
    secret: text("secret").notNull(),
    backupCodes: text("backup_codes").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** False while enrolment is waiting for the first code. */
    verified: boolean("verified").default(true),
    failedVerificationCount: integer("failed_verification_count").default(0),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
  },
  (t) => [index("two_factor_user_id_idx").on(t.userId), index("two_factor_secret_idx").on(t.secret)],
);

export const rateLimit = pgTable("rate_limit", {
  id: text("id").primaryKey(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});
