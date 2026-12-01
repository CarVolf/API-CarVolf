"use server";

import { and, eq, gt, isNull } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "@/server/db";
import { staff, verification } from "@bms-carvolf/database/schema";
import { logActivity } from "@/server/audit";
import { auth } from "@/server/auth/auth";
import { limit, limitByIp, RATE_LIMITS, tooManyMessage } from "@/server/rate-limit";
import { fieldErrorsFrom, type ActionResult } from "@/lib/action";
import { hashInviteToken, inviteIdentifier } from "./invite-token";
import { activatePlatformInvite } from "@/features/platform/admins/activation";
import { setPasswordSchema, type SetPasswordInput } from "./schemas";

const INVALID = "This link has expired or was already used. Ask whoever sent it for a new one.";

/**
 * Public: the one-time token is the credential. The verification row is consumed in a
 * single DELETE … RETURNING so a link can't be used twice, even by concurrent requests.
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

  const c = await auth.$context;
  const hashed = await c.password.hash(password);

  const [consumed] = await db
    .delete(verification)
    .where(and(eq(verification.identifier, inviteIdentifier(uid)), eq(verification.value, hashInviteToken(token)), gt(verification.expiresAt, new Date())))
    .returning({ id: verification.id });
  if (!consumed) return { ok: false, message: INVALID };

  const user = await c.internalAdapter.findUserById(uid);
  if (!user) return { ok: false, message: INVALID };

  const credential = (await c.internalAdapter.findAccounts(uid)).find((a) => a.providerId === "credential");
  if (credential) await c.internalAdapter.updateAccount(credential.id, { password: hashed });
  else await c.internalAdapter.linkAccount({ userId: uid, providerId: "credential", accountId: uid, password: hashed });
  // A CarVolf admin invited from the console becomes active once their password is set.
  await activatePlatformInvite(db, uid);
  // Garage staff: record it in each garage they belong to (the console path logs its own entry).
  const memberships = await db
    .select({ garageId: staff.garageId, staffId: staff.id })
    .from(staff)
    .where(and(eq(staff.userId, uid), isNull(staff.deletedAt))); // tenant-scope: by the invited user across their garages
  for (const m of memberships) {
    await logActivity(db, { user: { id: user.id, name: user.name, email: user.email }, garage: { id: m.garageId, name: "", code: "", status: "" }, staff: null }, {
      action: "update",
      entityType: "staff",
      entityId: m.staffId,
      summary: `${user.name} set their password from an invite link`,
    });
  }
  // A new password signs out every existing session for this user.
  await c.internalAdapter.deleteUserSessions(uid);

  redirect("/login");
}
