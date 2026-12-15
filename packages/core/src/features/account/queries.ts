import "server-only";
import { headers } from "next/headers";
import { connection } from "next/server";
import { and, count, eq, gt, isNull } from "drizzle-orm";
import { db } from "../../server/db";
import { platformAdmin, session, staff, user } from "@bms-carvolf/database/schema";
import { auth } from "../../server/auth/auth";
import type { AppContext } from "../../server/auth/session";
import { actingStaffId } from "../../lib/support";

/** What My Profile shows about the signed-in person. Callers have already resolved `ctx`. */
export async function myProfile(ctx: AppContext) {
  await connection(); // live sessions are counted against the current time
  const staffId = actingStaffId(ctx);
  const [[me], [sessions], current, member, [admin]] = await Promise.all([
    db
      .select({
        email: user.email,
        phone: user.phone,
        recoveryEmail: user.recoveryEmail,
        createdAt: user.createdAt,
        image: user.image,
        dateOfBirth: user.dateOfBirth,
        gender: user.gender,
        department: user.department,
        bio: user.bio,
        twoFactorEnabled: user.twoFactorEnabled,
      }).from(user).where(eq(user.id, ctx.user.id)),
    db.select({ n: count() }).from(session).where(and(eq(session.userId, ctx.user.id), gt(session.expiresAt, new Date()))),
    auth.api.getSession({ headers: await headers() }),
    staffId && ctx.garage
      ? db
          .select({ code: staff.employeeCode, phone: staff.phone, designation: staff.designation, joiningDate: staff.joiningDate })
          .from(staff)
          .where(and(eq(staff.id, staffId), eq(staff.garageId, ctx.garage.id), isNull(staff.deletedAt)))
      : Promise.resolve([]),
    db.select({ id: platformAdmin.id }).from(platformAdmin).where(eq(platformAdmin.userId, ctx.user.id)).limit(1),
  ]);
  return {
    email: me?.email ?? ctx.user.email,
    phone: me?.phone ?? member[0]?.phone ?? null,
    recoveryEmail: me?.recoveryEmail ?? null,
    image: me?.image ?? null,
    dateOfBirth: me?.dateOfBirth ?? null,
    gender: me?.gender ?? null,
    department: me?.department ?? null,
    bio: me?.bio ?? null,
    memberSince: me?.createdAt ?? null,
    signedInSince: current?.session.createdAt ?? null,
    otherDevices: Math.max(0, (sessions?.n ?? 1) - 1),
    staff: member[0] ?? null,
    twoFactorEnabled: Boolean(me?.twoFactorEnabled),
    /** A CarVolf console admin: their two-step sign-in is set in the console, not here. */
    consoleAdmin: Boolean(admin),
  };
}
export type MyProfile = Awaited<ReturnType<typeof myProfile>>;
