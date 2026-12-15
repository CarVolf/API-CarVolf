"use server";

import { randomUUID } from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "../../server/db";
import { account, session, staff, user, verification } from "@bms-carvolf/database/schema";
import { logActivity } from "../../server/audit";
import { auth } from "../../server/auth/auth";
import { recordSecurityEvent } from "../../server/auth/security-events";
import { limit, limitByIp, RATE_LIMITS, tooManyMessage } from "../../server/rate-limit";
import { fieldErrorsFrom, type ActionResult } from "../../lib/action";
import { hashInviteToken, inviteIdentifier } from "./invite-token";
import { activatePlatformInvite } from "../platform/admins/activation";
import { setPasswordSchema, type SetPasswordInput } from "./schemas";
import { forgetTrustedDevices } from "../../server/auth/revoke";

const INVALID = "This link has expired or was already used. Ask whoever sent it for a new one.";

/**
 * Public: the one-time token is the credential. Everything happens in one transaction (G8,
 * docs/security/rbac-permission-matrix.md): the link is consumed (DELETE … RETURNING, so two
 * concurrent requests can't both use it), the password is saved, a console invite is activated,
 * every existing session ends and the change is recorded. If any step fails, the link still works.
 */
export async function setPasswordFromInvite(input: SetPasswordInput): Promise<ActionResult> {
  const parsed = setPasswordSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error) };
  const { uid, token, password } = parsed.data;

  // Brake on guessing: per IP, and per invited user so a spread-out attack can't hammer one link.
  const ip = await limitByIp("set-password", RATE_LIMITS.setPasswordIp);
  const perUser = await limit(`app:set-password:uid:${uid}`, RATE_LIMITS.setPasswordUid);
  const refused = !ip.allowed ? ip : !perUser.allowed ? perUser : null;
  if (refused) return { ok: false, message: tooManyMessage(refused.retryAfter) };

  // Hashed before the token is checked, so a right and a wrong token take the same time.
  const hashed = await (await auth.$context).password.hash(password);

  const done = await db.transaction(async (tx) => {
    const [consumed] = await tx
      .delete(verification)
      .where(and(eq(verification.identifier, inviteIdentifier(uid)), eq(verification.value, hashInviteToken(token)), gt(verification.expiresAt, new Date())))
      .returning({ id: verification.id });
    if (!consumed) return false;
    const [person] = await tx.select({ id: user.id, name: user.name, email: user.email }).from(user).where(eq(user.id, uid));
    if (!person) return false;

    const [credential] = await tx
      .select({ id: account.id })
      .from(account)
      .where(and(eq(account.userId, uid), eq(account.providerId, "credential")));
    if (credential) await tx.update(account).set({ password: hashed, updatedAt: new Date() }).where(eq(account.id, credential.id));
    else await tx.insert(account).values({ id: randomUUID(), userId: uid, providerId: "credential", accountId: uid, password: hashed });

    // A CarVolf admin invited from the console becomes active once their password is set.
    await activatePlatformInvite(tx, uid);
    // Garage staff: record it in each garage they belong to (the console path logs its own entry).
    const memberships = await tx
      .select({ garageId: staff.garageId, staffId: staff.id })
      .from(staff)
      .where(and(eq(staff.userId, uid), isNull(staff.deletedAt))); // tenant-scope: by the invited user across their garages
    for (const m of memberships) {
      await logActivity(tx, { user: person, garage: { id: m.garageId, name: "", code: "", status: "" }, staff: null }, {
        action: "update",
        entityType: "staff",
        entityId: m.staffId,
        summary: `${person.name} set their password from an invite link`,
      });
    }
    // A new password signs out every existing session for this person, in both apps.
    const ended = await tx.delete(session).where(eq(session.userId, uid)).returning({ id: session.id });
    // A new password also ends "Trust this device": the next console sign-in asks for a code.
    await forgetTrustedDevices(tx, [uid]);
    await recordSecurityEvent(tx, { event: "password_changed", userId: uid, detail: { via: "invite_link", sessionsEnded: ended.length } });
    return true;
  });
  if (!done) return { ok: false, message: INVALID };
  redirect("/login");
}
