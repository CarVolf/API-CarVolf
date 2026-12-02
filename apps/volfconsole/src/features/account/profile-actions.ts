"use server";

import { headers } from "next/headers";
import { and, eq, isNull, ne } from "drizzle-orm";
import { db } from "@/server/db";
import { account, session, staff, user } from "@bms-carvolf/database/schema";
import { auth } from "@/server/auth/auth";
import { getContext, type AppContext } from "@/server/auth/session";
import { logActivity } from "@/server/audit";
import { recordSecurityEvent } from "@/server/auth/security-events";
import { limitByUser, RATE_LIMITS, tooManyMessage } from "@/server/rate-limit";
import { actingStaffId } from "@/lib/support";
import { fieldErrorsFrom, type ActionResult } from "@/lib/action";
import { passwordChangeSchema, profileSchema, SAME_AS_SIGN_IN, type PasswordChangeInput, type ProfileInput } from "./schemas";
import { forgetTrustedDevices } from "@/server/auth/revoke";

/** Any signed-in person may edit their own profile; a temporary password only opens Change Password. */
async function me(): Promise<AppContext | ActionResult<never>> {
  const ctx = await getContext();
  if (!ctx) return { ok: false, message: "Your session ended. Sign in again." };
  if (ctx.mustChangePassword) return { ok: false, message: "Choose your own password first." };
  return ctx;
}
const isError = (v: AppContext | ActionResult<never>): v is ActionResult<never> => "ok" in v;
const actor = (ctx: AppContext) => ({ user: ctx.user, garage: ctx.support ? null : ctx.garage, staff: ctx.support ? null : ctx.staff });

async function currentSessionId(): Promise<string | null> {
  const s = await auth.api.getSession({ headers: await headers() });
  return s?.session.id ?? null;
}

/**
 * Name and mobile. Garage staff carry the same name and mobile on their staff record in every
 * garage they work at, so the Staff list matches; a garage needs a mobile to reach its people.
 */
export async function updateMyProfile(input: ProfileInput): Promise<ActionResult> {
  const ctx = await me();
  if (isError(ctx)) return ctx;
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error) };
  const { name, phone, recoveryEmail } = parsed.data;
  const isStaff = Boolean(actingStaffId(ctx));
  if (isStaff && !phone) return { ok: false, message: "Check the highlighted fields.", fieldErrors: { phone: ["Your garage reaches you on this number. Enter it."] } };

  const [before] = await db.select({ name: user.name, phone: user.phone, email: user.email, recoveryEmail: user.recoveryEmail }).from(user).where(eq(user.id, ctx.user.id));
  if (recoveryEmail && recoveryEmail === before?.email) return { ok: false, message: "Check the highlighted fields.", fieldErrors: { recoveryEmail: [SAME_AS_SIGN_IN] } };
  if (before?.name === name && (before?.phone ?? null) === (phone ?? null) && (before?.recoveryEmail ?? null) === (recoveryEmail ?? null)) {
    return { ok: false, message: "Nothing changed." };
  }
  await db.transaction(async (tx) => {
    await tx.update(user).set({ name, phone: phone ?? null, recoveryEmail: recoveryEmail ?? null, updatedAt: new Date() }).where(eq(user.id, ctx.user.id));
    // tenant-scope: the person's own staff records, in every garage they belong to
    await tx.update(staff).set({ name, ...(phone ? { phone } : {}), updatedAt: new Date() }).where(and(eq(staff.userId, ctx.user.id), isNull(staff.deletedAt)));
    await logActivity(tx, actor(ctx), {
      action: "update",
      entityType: "user",
      entityId: ctx.user.id,
      summary: `${name} updated their profile`,
      before: { name: before?.name ?? null, phone: before?.phone ?? null, recoveryEmail: before?.recoveryEmail ?? null },
      after: { name, phone: phone ?? null, recoveryEmail: recoveryEmail ?? null },
    });
  });
  return { ok: true, data: undefined, message: "Profile updated." };
}

/** Change Password: the current password must be typed again. Other devices are signed out; this one stays. */
export async function changeMyPassword(input: PasswordChangeInput): Promise<ActionResult> {
  const ctx = await me();
  if (isError(ctx)) return ctx;
  const parsed = passwordChangeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error) };
  const limited = await limitByUser("change-password", ctx.user.id, RATE_LIMITS.changePasswordUser);
  if (!limited.allowed) return { ok: false, message: tooManyMessage(limited.retryAfter, "attempts") };

  const c = await auth.$context;
  const credential = (await c.internalAdapter.findAccounts(ctx.user.id)).find((a) => a.providerId === "credential");
  const ok = credential?.password ? await c.password.verify({ hash: credential.password, password: parsed.data.current }) : false;
  if (!credential || !ok) return { ok: false, message: "Check the highlighted fields.", fieldErrors: { current: ["That isn't your current password."] } };

  const hashed = await c.password.hash(parsed.data.password);
  const keep = await currentSessionId();
  const signedOut = await db.transaction(async (tx) => {
    await tx.update(account).set({ password: hashed, updatedAt: new Date() }).where(eq(account.id, credential.id));
    const gone = await tx
      .delete(session)
      .where(keep ? and(eq(session.userId, ctx.user.id), ne(session.id, keep)) : eq(session.userId, ctx.user.id))
      .returning({ id: session.id });
    await logActivity(tx, actor(ctx), { action: "update", entityType: "user", entityId: ctx.user.id, summary: `${ctx.user.name} changed their password` });
    // A new password also ends "Trust this device": the next console sign-in asks for a code.
    await forgetTrustedDevices(tx, [ctx.user.id]);
    await recordSecurityEvent(tx, { event: "password_changed", userId: ctx.user.id, detail: { otherSessionsEnded: gone.length } });
    return gone.length;
  });
  return { ok: true, data: undefined, message: signedOut ? `Password changed. Signed out ${signedOut} other ${signedOut === 1 ? "device" : "devices"}.` : "Password changed." };
}

/** Sign out everywhere except this browser, e.g. after using a shared counter computer. */
export async function signOutOtherDevices(): Promise<ActionResult> {
  const ctx = await me();
  if (isError(ctx)) return ctx;
  const keep = await currentSessionId();
  if (!keep) return { ok: false, message: "Your session ended. Sign in again." };
  const n = await db.transaction(async (tx) => {
    const gone = await tx.delete(session).where(and(eq(session.userId, ctx.user.id), ne(session.id, keep))).returning({ id: session.id });
    if (gone.length) await logActivity(tx, actor(ctx), { action: "update", entityType: "user", entityId: ctx.user.id, summary: `${ctx.user.name} signed out ${gone.length} other ${gone.length === 1 ? "device" : "devices"}` });
    if (gone.length) await recordSecurityEvent(tx, { event: "session_revoked", userId: ctx.user.id, detail: { reason: "signed_out_other_devices", sessions: gone.length } });
    return gone.length;
  });
  return { ok: true, data: undefined, message: n ? `Signed out ${n} other ${n === 1 ? "device" : "devices"}.` : "No other devices were signed in." };
}
