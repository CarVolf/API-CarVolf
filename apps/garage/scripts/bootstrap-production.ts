/**
 * First-time production setup. Loads master data (states and cities, vehicle master, service
 * master, parts taxonomy, plans) and creates the first CarVolf Super Admin without a password:
 * it prints a one-time set-password link (72 hours) instead. No demo garage, no demo logins.
 *
 * Safe to re-run: masters are idempotent, and the admin step is skipped once any active Super
 * Admin exists. Run it from a trusted machine against the direct (unpooled) connection string,
 * after migrations:
 *
 *   DATABASE_URL=<direct url> BETTER_AUTH_SECRET=... BETTER_AUTH_URL=https://app.example.com \
 *     npx tsx --conditions=react-server scripts/bootstrap-production.ts \
 *     --email founder@example.com --name "Founder Name"
 *
 * Omit --email to load masters only. The link is printed once and is not stored anywhere
 * (only its SHA-256 is, like every invite); don't paste it into tickets or chat history.
 */
import { randomUUID } from "node:crypto";
import { parseArgs } from "node:util";

const { values: args } = parseArgs({
  options: { email: { type: "string" }, name: { type: "string" }, "masters-only": { type: "boolean", default: false } },
});

async function main() {
  if (process.env.SEED_DEMO_USERS === "true") {
    throw new Error("SEED_DEMO_USERS=true is set. Unset it: production bootstrap never creates demo data.");
  }
  const { and, eq } = await import("drizzle-orm");
  const { db } = await import("@bms-carvolf/core/server/db");
  const { env } = await import("@bms-carvolf/core/env");
  const s = await import("@bms-carvolf/database/schema");
  const { auth } = await import("@bms-carvolf/core/server/auth/auth");
  const { loadMasters } = await import("./lib/masters");
  const { hashInviteToken, INVITE_TTL_MS, inviteIdentifier, newInviteToken, setPasswordUrl } = await import("@bms-carvolf/core/features/staff/invite-token");

  await loadMasters(db);
  if (args["masters-only"] || !args.email) {
    console.log("Masters loaded. No Super Admin requested (pass --email and --name to create one).");
    return;
  }

  const email = args.email.trim().toLowerCase();
  const name = (args.name ?? "").trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error("--email must be an email address");
  if (name.length < 2) throw new Error('--name is required, e.g. --name "Founder Name"');

  const [active] = await db
    .select({ id: s.platformAdmin.id })
    .from(s.platformAdmin)
    .where(and(eq(s.platformAdmin.role, "super_admin"), eq(s.platformAdmin.status, "active")))
    .limit(1);
  if (active) {
    console.log("An active Super Admin already exists. Invite further admins from the console (Admins).");
    return;
  }

  const c = await auth.$context;
  const found = await c.internalAdapter.findUserByEmail(email);
  const userId = found ? found.user.id : (await c.internalAdapter.createUser({ email, name, emailVerified: false }, { method: "admin" })).id;

  const token = newInviteToken();
  await db.transaction(async (tx) => {
    const [existing] = await tx.select({ id: s.platformAdmin.id }).from(s.platformAdmin).where(eq(s.platformAdmin.userId, userId)).for("update");
    if (existing) {
      await tx.update(s.platformAdmin).set({ role: "super_admin", status: "invited", areas: [] }).where(eq(s.platformAdmin.id, existing.id));
    } else {
      await tx.insert(s.platformAdmin).values({ userId, role: "super_admin", status: "invited" });
    }
    // Same token scheme as console invites: the /set-password page consumes it and activates the admin.
    await tx.delete(s.verification).where(eq(s.verification.identifier, inviteIdentifier(userId)));
    await tx.insert(s.verification).values({ id: randomUUID(), identifier: inviteIdentifier(userId), value: hashInviteToken(token), expiresAt: new Date(Date.now() + INVITE_TTL_MS) });
    await tx.insert(s.activityLog).values({ actorLabel: "bootstrap-production", action: "create", entityType: "platform_admin", entityId: userId, summary: `Bootstrapped Super Admin ${email}` });
  });

  console.log(`\nSuper Admin invited: ${email}`);
  console.log("Open this link once to set the password (expires in 72 hours):\n");
  console.log(`  ${setPasswordUrl(env.BETTER_AUTH_URL, token, userId)}\n`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
