"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq, ne } from "drizzle-orm";
import { db } from "../../server/db";
import { account, session, user } from "@bms-carvolf/database/schema";
import { auth } from "../../server/auth/auth";
import { getContext, homeFor } from "../../server/auth/session";
import { logActivity } from "../../server/audit";
import { recordSecurityEvent } from "../../server/auth/security-events";
import { limitByUser, RATE_LIMITS, tooManyMessage } from "../../server/rate-limit";
import { fieldErrorsFrom, type ActionResult } from "../../lib/action";
import { changePasswordSchema, type ChangePasswordInput } from "./schemas";
import { forgetTrustedDevices } from "../../server/auth/revoke";

/**
 * Swap a temporary password for the person's own. The temporary one must be typed again, so
 * an unattended signed-in browser can't be taken over. Other sessions are signed out; this
 * one carries on to the person's home.
 */
export async function changeTemporaryPassword(input: ChangePasswordInput): Promise<ActionResult> {
  const ctx = await getContext();
  if (!ctx) return { ok: false, message: "Your session ended. Sign in again with the temporary password." };
  if (!ctx.mustChangePassword) redirect(homeFor(ctx));
  const parsed = changePasswordSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error) };
  const limited = await limitByUser("change-password", ctx.user.id, RATE_LIMITS.changePasswordUser);
  if (!limited.allowed) return { ok: false, message: tooManyMessage(limited.retryAfter, "attempts") };

  const c = await auth.$context;
  const credential = (await c.internalAdapter.findAccounts(ctx.user.id)).find((a) => a.providerId === "credential");
  const matches = credential?.password ? await c.password.verify({ hash: credential.password, password: parsed.data.current }) : false;
  if (!credential || !matches) return { ok: false, message: "Check the highlighted fields.", fieldErrors: { current: ["That isn't the temporary password you signed in with."] } };

  const hashed = await c.password.hash(parsed.data.password);
  const current = await auth.api.getSession({ headers: await headers() });
  await db.transaction(async (tx) => {
    await tx.update(account).set({ password: hashed, updatedAt: new Date() }).where(eq(account.id, credential.id));
    await tx.update(user).set({ mustChangePassword: false }).where(eq(user.id, ctx.user.id));
    // Anyone else who saw the temporary password and signed in with it is signed out.
    const ended = await tx
      .delete(session)
      .where(current ? and(eq(session.userId, ctx.user.id), ne(session.id, current.session.id)) : eq(session.userId, ctx.user.id))
      .returning({ id: session.id });
    // A new password also ends "Trust this device": the next console sign-in asks for a code.
    await forgetTrustedDevices(tx, [ctx.user.id]);
    await recordSecurityEvent(tx, { event: "password_changed", userId: ctx.user.id, detail: { replacedTemporary: true, otherSessionsEnded: ended.length } });
    await logActivity(tx, { user: ctx.user, garage: ctx.garage, staff: ctx.staff }, {
      action: "update",
      entityType: "user",
      entityId: ctx.user.id,
      summary: `${ctx.user.name} replaced their temporary password`,
    });
  });
  redirect(homeFor({ ...ctx, mustChangePassword: false }));
}
